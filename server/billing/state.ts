/**
 * Reading Razorpay's subscription objects and webhook events, and the billing
 * state they mean for a workspace. Pure (zod and relative .ts imports only)
 * so node:test covers the mapping. Every field is validated: even a signed
 * payload is only read through these schemas.
 */
import { z } from "zod";
import {
  FREE_VIEW,
  isSubscriptionStatus,
  planForStatus,
  type BillingInterval,
  type BillingPlan,
  type BillingStatus,
  type BillingView,
  type SubscriptionStatus,
} from "../../lib/billing.ts";
import { NOTES_SOURCE, intervalForPlanId, type PlanIds, type RazorpayMode } from "./config.ts";

/** Razorpay ids are a prefix and an underscore, then letters and digits. */
export const SUBSCRIPTION_ID = /^sub_[A-Za-z0-9]{1,40}$/;
export const PAYMENT_ID = /^pay_[A-Za-z0-9]{1,40}$/;

/** The parts of a Razorpay subscription entity this app reads. */
export interface SubscriptionSnapshot {
  id: string;
  planId: string | null;
  status: SubscriptionStatus;
  /** End of the current billing cycle (current_end). */
  currentEnd: Date | null;
  /** String-valued notes only (Razorpay sends [] when there are none). */
  notes: Record<string, string>;
}

const subscriptionSchema = z.object({
  id: z.string().regex(SUBSCRIPTION_ID),
  plan_id: z.string().max(64).nullish(),
  status: z.string().max(32),
  current_end: z.number().int().positive().nullish(),
  notes: z.unknown().optional(),
});

function stringNotes(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

/** A subscription entity from the API or a webhook, or null if it isn't one (or has a status we don't know). */
export function parseSubscription(entity: unknown): SubscriptionSnapshot | null {
  const parsed = subscriptionSchema.safeParse(entity);
  if (!parsed.success || !isSubscriptionStatus(parsed.data.status)) return null;
  const s = parsed.data;
  return {
    id: s.id,
    planId: s.plan_id ?? null,
    status: s.status as SubscriptionStatus,
    currentEnd: s.current_end ? new Date(s.current_end * 1000) : null,
    notes: stringNotes(s.notes),
  };
}

/** Subscription events the webhook acts on (https://razorpay.com/docs/webhooks/subscriptions/). */
export const SUBSCRIPTION_EVENTS = [
  "subscription.authenticated",
  "subscription.activated",
  "subscription.charged",
  "subscription.pending",
  "subscription.halted",
  "subscription.cancelled",
  "subscription.completed",
  "subscription.paused",
  "subscription.resumed",
  "subscription.updated",
] as const;

/** Every event to tick when creating the webhook in Razorpay. */
export const WEBHOOK_EVENTS = [...SUBSCRIPTION_EVENTS, "payment.failed"] as const;

export function isHandledEvent(name: string): boolean {
  return (WEBHOOK_EVENTS as readonly string[]).includes(name);
}

export interface WebhookEvent {
  name: string;
  /** When Razorpay created the event (unix seconds). Orders out-of-order deliveries. */
  createdAt: number;
  /** Every subscription event carries the subscription as it was then. */
  subscription: SubscriptionSnapshot | null;
  payment: { id: string; invoiceId: string | null } | null;
}

const eventSchema = z.object({
  event: z.string().min(1).max(100),
  created_at: z.number().int().nonnegative(),
  payload: z.object({
    subscription: z.object({ entity: z.unknown() }).optional(),
    payment: z
      .object({ entity: z.object({ id: z.string().regex(PAYMENT_ID), invoice_id: z.string().max(64).nullish() }) })
      .optional()
      // A payment we can't read doesn't make the subscription in the same event unreadable.
      .catch(undefined),
  }),
});

/** The webhook body, parsed only after its signature checked out. Null if it isn't an event we can read. */
export function parseWebhookEvent(rawBody: string): WebhookEvent | null {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return null;
  }
  const parsed = eventSchema.safeParse(json);
  if (!parsed.success) return null;
  const { event, created_at, payload } = parsed.data;
  return {
    name: event,
    createdAt: created_at,
    subscription: payload.subscription ? parseSubscription(payload.subscription.entity) : null,
    payment: payload.payment ? { id: payload.payment.entity.id, invoiceId: payload.payment.entity.invoice_id ?? null } : null,
  };
}

/** What a subscription's state means for the workspace's billing record. */
export interface BillingState {
  status: SubscriptionStatus;
  plan: BillingPlan;
  interval: BillingInterval | null;
  razorpayPlanId: string | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
}

/** The fields of the stored record a new snapshot builds on (null when the record tracks another subscription). */
export interface PreviousState {
  interval: BillingInterval | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
}

/** States after which nothing more is charged: a scheduled cancellation is done. */
const ENDED: readonly SubscriptionStatus[] = ["cancelled", "completed", "expired"];

/**
 * The billing state a subscription snapshot means. Pro or Free follows the
 * status (lib/billing.ts). A cancellation the user scheduled is remembered
 * until the subscription really ends: Razorpay keeps it active until then.
 */
export function stateFromSnapshot(snapshot: SubscriptionSnapshot, previous: PreviousState | null, plans: PlanIds): BillingState {
  return {
    status: snapshot.status,
    plan: planForStatus(snapshot.status),
    interval: intervalForPlanId(snapshot.planId, plans) ?? previous?.interval ?? null,
    razorpayPlanId: snapshot.planId,
    currentPeriodEnd: snapshot.currentEnd ?? previous?.currentPeriodEnd ?? null,
    cancelAtPeriodEnd: ENDED.includes(snapshot.status) ? false : (previous?.cancelAtPeriodEnd ?? false),
  };
}

/**
 * Razorpay may deliver webhooks out of order. An event is applied only if it
 * isn't older than the last one applied to the same subscription; one from
 * the same second is applied (the later delivery wins).
 */
export function isCurrentEvent(lastEventAt: number | null, createdAt: number): boolean {
  return lastEventAt === null || createdAt >= lastEventAt;
}

/**
 * The workspace a subscription's notes name, but only for a subscription this
 * app created (its notes carry our marker and the same test/live mode, and
 * it's for one of our plans). Used only when no stored record has the id.
 */
export function workspaceFromNotes(snapshot: SubscriptionSnapshot, mode: RazorpayMode | null, plans: PlanIds): string | null {
  const { notes } = snapshot;
  if (!mode || notes.source !== NOTES_SOURCE || notes.mode !== mode) return null;
  if (!intervalForPlanId(snapshot.planId, plans)) return null;
  const workspaceId = notes.workspaceId?.trim();
  return workspaceId && workspaceId.length <= 100 ? workspaceId : null;
}

/** The stored billing record, as far as these rules need it. */
export interface BillingRef extends PreviousState {
  workspaceId: string;
  subscriptionId: string | null;
  status: BillingStatus;
  mode: RazorpayMode | null;
}

/**
 * Whether a subscription found through its notes may become the workspace's
 * current one. Never over one that can still be charged: that would hide a
 * second, paying subscription (it's logged for the owner to refund instead).
 */
export function mayAdoptSubscription(current: BillingRef | null, mode: RazorpayMode | null): boolean {
  if (!current || !current.subscriptionId || current.mode !== mode) return true;
  return planForStatus(current.status) === "free";
}

/**
 * What the Billing page shows for a stored record. A subscription made with
 * the other mode's keys (a test payment, now that live keys are in) doesn't
 * count. A cancellation whose paid period is over counts as ended even if
 * Razorpay's subscription.cancelled hasn't arrived yet.
 */
export function billingViewOf(record: BillingRef | null, mode: RazorpayMode | null, now: Date = new Date()): BillingView {
  if (!record || !record.subscriptionId) return FREE_VIEW;
  if (mode && record.mode !== mode) return FREE_VIEW;
  const ended = record.cancelAtPeriodEnd && record.currentPeriodEnd !== null && record.currentPeriodEnd.getTime() <= now.getTime();
  const status: BillingStatus = ended && planForStatus(record.status) === "pro" ? "cancelled" : record.status;
  const plan = planForStatus(status);
  return {
    plan,
    status,
    interval: record.interval,
    currentPeriodEnd: record.currentPeriodEnd ? record.currentPeriodEnd.toISOString() : null,
    cancelAtPeriodEnd: plan === "pro" && record.cancelAtPeriodEnd,
  };
}
