/**
 * The Razorpay webhook's decisions, with the database and the Razorpay API
 * passed in (server/services/billing.ts wires the real ones), so node:test
 * runs the whole flow against an in-memory store.
 *
 * 1. Verify X-Razorpay-Signature over the raw body; anything else is 400.
 * 2. Parse; events we don't handle or can't read are answered 200 and dropped.
 * 3. Claim the event id (x-razorpay-event-id): a duplicate delivery is 200 and nothing else.
 * 4. Find the workspace from the stored subscription id (or, for a subscription this
 *    app created, its notes) and save the state the event's snapshot means.
 * 5. A failure releases the claim and answers 500, so Razorpay's retry is processed.
 */
import { createHash } from "node:crypto";
import type { PlanIds, RazorpayMode } from "./config.ts";
import { verifyWebhookSignature } from "./signature.ts";
import {
  isHandledEvent,
  mayAdoptSubscription,
  parseWebhookEvent,
  stateFromSnapshot,
  workspaceFromNotes,
  type BillingRef,
  type BillingState,
  type WebhookEvent,
} from "./state.ts";

export type BillingAuditKind = "billing.webhook" | "billing.payment_failed";

export interface StateChange {
  subscriptionId: string;
  /**
   * The subscription the record must still have for the change to apply:
   * the same id normally, another (or null for none) when adopting this one.
   */
  expected: string | null;
  state: BillingState;
  /** The event's created_at; an older event than the last applied one is skipped. */
  eventAt: number;
  mode: RazorpayMode;
}

export interface WebhookDeps {
  webhookSecret: string | undefined;
  /** Test or live, from the current key id. */
  mode: RazorpayMode | null;
  plans: PlanIds;
  /** Records the event id. False if it was already recorded (a duplicate delivery). */
  claimEvent(eventId: string, name: string): Promise<boolean>;
  /** Forgets a claimed event after a failure, so Razorpay's retry is processed. */
  releaseEvent(eventId: string): Promise<void>;
  findBySubscription(subscriptionId: string): Promise<BillingRef | null>;
  /** The workspace's billing record; `exists` is false when the workspace itself is gone. */
  findWorkspace(workspaceId: string): Promise<{ exists: boolean; billing: BillingRef | null }>;
  /** True if saved; false if the record moved on (another subscription, or a newer event). */
  applyState(workspaceId: string, change: StateChange): Promise<boolean>;
  /** The subscription an invoice belongs to (Razorpay API), or null. */
  subscriptionForInvoice(invoiceId: string): Promise<string | null>;
  audit(kind: BillingAuditKind, workspaceId: string, detail: string): Promise<void>;
}

export interface WebhookRequest {
  rawBody: string;
  signature: string | null;
  eventId: string | null;
}

export type WebhookOutcome = { status: 200; note: string } | { status: 400 } | { status: 500; error: unknown };

/** The event id Razorpay sends, or (if it's missing or odd) a digest of the body: a retry has the same body. */
export function eventKey(eventId: string | null, rawBody: string): string {
  if (eventId && /^[A-Za-z0-9_-]{1,100}$/.test(eventId)) return eventId;
  return `body-${createHash("sha256").update(rawBody, "utf8").digest("hex")}`;
}

export async function handleWebhook(deps: WebhookDeps, request: WebhookRequest): Promise<WebhookOutcome> {
  if (!verifyWebhookSignature(request.rawBody, request.signature, deps.webhookSecret)) return { status: 400 };

  const event = parseWebhookEvent(request.rawBody);
  if (!event) return { status: 200, note: "unreadable" };
  if (!isHandledEvent(event.name)) return { status: 200, note: "not handled" };

  const key = eventKey(request.eventId, request.rawBody);
  if (!(await deps.claimEvent(key, event.name))) return { status: 200, note: "duplicate" };

  try {
    const note = event.name === "payment.failed" ? await paymentFailed(deps, event) : await subscriptionChanged(deps, event);
    return { status: 200, note };
  } catch (error) {
    await deps.releaseEvent(key).catch(() => undefined);
    return { status: 500, error };
  }
}

async function subscriptionChanged(deps: WebhookDeps, event: WebhookEvent): Promise<string> {
  const snapshot = event.subscription;
  if (!snapshot) return "no subscription";

  let record = await deps.findBySubscription(snapshot.id);
  let expected: string | null = snapshot.id;
  let mode = record?.mode ?? null;

  if (!record) {
    // Not stored under this id: only a subscription this app created may be matched by its notes.
    const workspaceId = workspaceFromNotes(snapshot, deps.mode, deps.plans);
    if (!workspaceId || !deps.mode) return "unknown subscription";
    const found = await deps.findWorkspace(workspaceId);
    if (!found.exists) return "workspace gone";
    if (!mayAdoptSubscription(found.billing, deps.mode)) {
      await deps.audit(
        "billing.webhook",
        workspaceId,
        `${event.name} for ${snapshot.id} (${snapshot.status}) ignored: the workspace already pays through ${found.billing?.subscriptionId}`,
      );
      return "another subscription is current";
    }
    expected = found.billing?.subscriptionId ?? null;
    mode = deps.mode;
    record = { workspaceId, subscriptionId: null, status: "none", mode, interval: null, currentPeriodEnd: null, cancelAtPeriodEnd: false };
  }

  // A record that tracked another subscription lends it nothing.
  const previous = record.subscriptionId === snapshot.id ? record : null;
  const state = stateFromSnapshot(snapshot, previous, deps.plans);
  const applied = await deps.applyState(record.workspaceId, {
    subscriptionId: snapshot.id,
    expected,
    state,
    eventAt: event.createdAt,
    mode: mode ?? deps.mode ?? "live",
  });
  if (!applied) return "stale";
  await deps.audit("billing.webhook", record.workspaceId, `${event.name} ${snapshot.id}: ${state.status}`);
  return "applied";
}

async function paymentFailed(deps: WebhookDeps, event: WebhookEvent): Promise<string> {
  const invoiceId = event.payment?.invoiceId;
  if (!invoiceId) return "not a subscription payment";
  let subscriptionId: string | null;
  try {
    subscriptionId = await deps.subscriptionForInvoice(invoiceId);
  } catch {
    // Only feeds the security log; subscription.pending carries the state change.
    return "invoice lookup failed";
  }
  if (!subscriptionId) return "not a subscription payment";
  const record = await deps.findBySubscription(subscriptionId);
  if (!record) return "unknown subscription";
  await deps.audit("billing.payment_failed", record.workspaceId, `${event.payment?.id} on ${subscriptionId}`);
  return "recorded";
}
