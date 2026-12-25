import "server-only";
import type { Document } from "mongodb";
import { defineCollection } from "../db/client";
import { trustedScope, type WorkspaceScope } from "../db/scope";
import type { BillingInterval, BillingPlan, BillingStatus } from "../../lib/billing";
import type { RazorpayMode } from "../billing/config";
import type { BillingRef, BillingState } from "../billing/state";
import type { StateChange } from "../billing/webhook";

/**
 * Each workspace's Pro subscription (one record, _id = workspaceId), and the
 * Razorpay webhook events already handled. Stores Razorpay ids, the plan and
 * its status, never card, UPI or bank details: Razorpay keeps those.
 */
export interface BillingDoc extends Document {
  _id: string;
  workspaceId: string;
  /** The Razorpay keys' mode when the subscription was created: test subscriptions never count under live keys. */
  mode: RazorpayMode;
  subscriptionId: string | null;
  razorpayPlanId: string | null;
  plan: BillingPlan;
  interval: BillingInterval | null;
  status: BillingStatus;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  /** created_at of the last webhook event applied (unix seconds): older deliveries are skipped. */
  lastEventAt: number | null;
  updatedAt: Date;
}

/** One handled Razorpay webhook event, by its event id. Ids only; kept long enough to outlast Razorpay's 24 hours of retries. */
interface BillingEventDoc extends Document {
  _id: string;
  event: string;
  receivedAt: Date;
}

const EVENT_RETENTION_DAYS = 30;

/** Repository-internal: use the functions below. */
const billingCollection = defineCollection<BillingDoc>("billing", [
  // A subscription belongs to one workspace at most.
  { key: { subscriptionId: 1 }, name: "subscription", unique: true, partialFilterExpression: { subscriptionId: { $type: "string" } } },
]);

const billingEvents = defineCollection<BillingEventDoc>("billing_events", [
  { key: { receivedAt: 1 }, name: "ttl", expireAfterSeconds: EVENT_RETENTION_DAYS * 86_400 },
]);

/** The stored record, as the billing rules see it. */
export interface BillingRecord extends BillingRef {
  mode: RazorpayMode;
  razorpayPlanId: string | null;
  plan: BillingPlan;
}

function toRecord(doc: BillingDoc): BillingRecord {
  return {
    workspaceId: doc.workspaceId,
    mode: doc.mode,
    subscriptionId: doc.subscriptionId,
    razorpayPlanId: doc.razorpayPlanId,
    plan: doc.plan,
    interval: doc.interval,
    status: doc.status,
    currentPeriodEnd: doc.currentPeriodEnd,
    cancelAtPeriodEnd: doc.cancelAtPeriodEnd === true,
  };
}

function isDuplicateKey(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === 11000;
}

export async function getBilling(scope: WorkspaceScope): Promise<BillingRecord | null> {
  const doc = await (await billingCollection()).findOne({ _id: scope.workspaceId, workspaceId: scope.workspaceId });
  return doc ? toRecord(doc) : null;
}

/**
 * A new subscription was created for checkout: the record now tracks it
 * (status created, still Free). Only if the record still has `previous`, so
 * a webhook that just activated another subscription isn't overwritten.
 */
export async function saveCreatedSubscription(
  scope: WorkspaceScope,
  input: { previous: string | null; mode: RazorpayMode; subscriptionId: string; razorpayPlanId: string; interval: BillingInterval },
): Promise<boolean> {
  try {
    const result = await (await billingCollection()).updateOne(
      { _id: scope.workspaceId, workspaceId: scope.workspaceId, subscriptionId: input.previous },
      {
        $set: {
          mode: input.mode,
          subscriptionId: input.subscriptionId,
          razorpayPlanId: input.razorpayPlanId,
          plan: "free",
          interval: input.interval,
          status: "created",
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          lastEventAt: null,
          updatedAt: new Date(),
        },
        $setOnInsert: { workspaceId: scope.workspaceId },
      },
      { upsert: input.previous === null },
    );
    return result.matchedCount > 0 || result.upsertedCount > 0;
  } catch (err) {
    // The upsert raced another write for this workspace (or the subscription id is taken).
    if (isDuplicateKey(err)) return false;
    throw err;
  }
}

/** The state a verified checkout or a cancel call returned, for the subscription the record still tracks. */
export async function saveSubscriptionState(scope: WorkspaceScope, subscriptionId: string, state: BillingState): Promise<boolean> {
  const result = await (await billingCollection()).updateOne(
    { _id: scope.workspaceId, workspaceId: scope.workspaceId, subscriptionId },
    { $set: { ...state, updatedAt: new Date() } },
  );
  return result.matchedCount > 0;
}

/** Removes the workspace's billing record (workspace deletion, after its subscription was cancelled). */
export async function deleteWorkspaceBilling(scope: WorkspaceScope): Promise<void> {
  await (await billingCollection()).deleteOne({ _id: scope.workspaceId, workspaceId: scope.workspaceId });
}

/* ---------- Webhook only: the workspace comes from the stored record ---------- */

/** The record that tracks this subscription, with the workspace it's stored under. Webhook only. */
export async function findBillingBySubscriptionForWebhook(subscriptionId: string): Promise<{ scope: WorkspaceScope; record: BillingRecord } | null> {
  const doc = await (await billingCollection()).findOne({ subscriptionId, workspaceId: { $type: "string", $ne: "" } });
  return doc ? { scope: trustedScope(doc.workspaceId), record: toRecord(doc) } : null;
}

/**
 * Saves a webhook's state. Normally the record must still track this
 * subscription and the event mustn't be older than the last one applied
 * (isCurrentEvent in server/billing/state.ts). When adopting a subscription
 * found through its notes, the record must still have `expected` instead
 * (null: no subscription yet, and then the record may be created).
 */
export async function applyWebhookState(scope: WorkspaceScope, change: StateChange): Promise<boolean> {
  const adopting = change.expected !== change.subscriptionId;
  const filter = adopting
    ? { _id: scope.workspaceId, workspaceId: scope.workspaceId, subscriptionId: change.expected }
    : {
        _id: scope.workspaceId,
        workspaceId: scope.workspaceId,
        subscriptionId: change.subscriptionId,
        $or: [{ lastEventAt: null }, { lastEventAt: { $lte: change.eventAt } }],
      };
  try {
    const result = await (await billingCollection()).updateOne(
      filter,
      {
        $set: {
          ...change.state,
          subscriptionId: change.subscriptionId,
          lastEventAt: change.eventAt,
          updatedAt: new Date(),
          ...(adopting ? { mode: change.mode } : {}),
        },
        $setOnInsert: { workspaceId: scope.workspaceId },
      },
      { upsert: adopting && change.expected === null },
    );
    return result.matchedCount > 0 || result.upsertedCount > 0;
  } catch (err) {
    if (isDuplicateKey(err)) return false;
    throw err;
  }
}

/** Records a webhook event id. False if it was already there: a duplicate delivery. */
export async function claimBillingEvent(eventId: string, event: string): Promise<boolean> {
  try {
    await (await billingEvents()).insertOne({ _id: eventId, event: event.slice(0, 100), receivedAt: new Date() });
    return true;
  } catch (err) {
    if (isDuplicateKey(err)) return false;
    throw err;
  }
}

/** Forgets an event whose handling failed, so Razorpay's retry is handled. */
export async function releaseBillingEvent(eventId: string): Promise<void> {
  await (await billingEvents()).deleteOne({ _id: eventId });
}
