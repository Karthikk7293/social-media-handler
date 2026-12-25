import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { FREE_VIEW, SUBSCRIPTION_STATUSES, canCancel, canStartCheckout, planForStatus, type BillingView } from "../lib/billing.ts";
import { NOTES_SOURCE } from "../server/billing/config.ts";
import {
  billingViewOf,
  isCurrentEvent,
  isHandledEvent,
  mayAdoptSubscription,
  parseSubscription,
  parseWebhookEvent,
  stateFromSnapshot,
  workspaceFromNotes,
  type BillingRef,
  type SubscriptionSnapshot,
} from "../server/billing/state.ts";

const plans = { monthly: "plan_monthly1", yearly: "plan_yearly01" };
const periodEnd = 1769904000; // 2026-02-01

function entity(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub_00000000000001",
    entity: "subscription",
    plan_id: "plan_monthly1",
    status: "active",
    current_start: 1767225600,
    current_end: periodEnd,
    notes: { workspaceId: "ws-1", source: NOTES_SOURCE, mode: "test" },
    ...overrides,
  };
}

function snapshot(overrides: Partial<SubscriptionSnapshot> = {}): SubscriptionSnapshot {
  return {
    id: "sub_00000000000001",
    planId: "plan_monthly1",
    status: "active",
    currentEnd: new Date(periodEnd * 1000),
    notes: { workspaceId: "ws-1", source: NOTES_SOURCE, mode: "test" },
    ...overrides,
  };
}

function record(overrides: Partial<BillingRef> = {}): BillingRef {
  return {
    workspaceId: "ws-1",
    subscriptionId: "sub_00000000000001",
    status: "active",
    mode: "test",
    interval: "monthly",
    currentPeriodEnd: new Date(periodEnd * 1000),
    cancelAtPeriodEnd: false,
    ...overrides,
  };
}

describe("subscription status → plan", () => {
  test("Pro while Razorpay can charge it: authorised, active, retrying", () => {
    assert.equal(planForStatus("authenticated"), "pro");
    assert.equal(planForStatus("active"), "pro");
    assert.equal(planForStatus("pending"), "pro");
  });

  test("Free otherwise: never paid, retries exhausted, paused or ended", () => {
    for (const status of ["none", "created", "halted", "cancelled", "completed", "expired", "paused"] as const) {
      assert.equal(planForStatus(status), "free", status);
    }
  });

  test("every Razorpay status is covered", () => {
    assert.deepEqual([...SUBSCRIPTION_STATUSES].sort(), ["active", "authenticated", "cancelled", "completed", "created", "expired", "halted", "paused", "pending"]);
  });
});

describe("reading subscriptions", () => {
  test("keeps the fields billing needs and converts current_end", () => {
    const s = parseSubscription(entity());
    assert.ok(s);
    assert.equal(s.id, "sub_00000000000001");
    assert.equal(s.status, "active");
    assert.equal(s.planId, "plan_monthly1");
    assert.equal(s.currentEnd?.toISOString(), "2026-02-01T00:00:00.000Z");
    assert.deepEqual(s.notes, { workspaceId: "ws-1", source: NOTES_SOURCE, mode: "test" });
  });

  test("Razorpay's empty notes ([]) and non-string notes are dropped", () => {
    assert.deepEqual(parseSubscription(entity({ notes: [] }))?.notes, {});
    assert.deepEqual(parseSubscription(entity({ notes: { workspaceId: 7, source: NOTES_SOURCE } }))?.notes, { source: NOTES_SOURCE });
  });

  test("refuses anything that isn't a subscription we understand", () => {
    assert.equal(parseSubscription(entity({ status: "resumed" })), null, "unknown status");
    assert.equal(parseSubscription(entity({ id: "pay_00000000000001" })), null);
    assert.equal(parseSubscription(entity({ id: "sub_../../x" })), null);
    assert.equal(parseSubscription(null), null);
    assert.equal(parseSubscription("sub_00000000000001"), null);
  });
});

describe("reading webhook events", () => {
  const body = (event: string, payload: Record<string, unknown>) =>
    JSON.stringify({ entity: "event", account_id: "acc_00000000000001", event, contains: Object.keys(payload), payload, created_at: 1767225700 });

  test("a subscription event carries its snapshot and creation time", () => {
    const e = parseWebhookEvent(body("subscription.charged", { subscription: { entity: entity() }, payment: { entity: { id: "pay_00000000000001", invoice_id: "inv_00000000000001" } } }));
    assert.ok(e);
    assert.equal(e.name, "subscription.charged");
    assert.equal(e.createdAt, 1767225700);
    assert.equal(e.subscription?.status, "active");
    assert.deepEqual(e.payment, { id: "pay_00000000000001", invoiceId: "inv_00000000000001" });
  });

  test("payment.failed carries only the payment", () => {
    const e = parseWebhookEvent(body("payment.failed", { payment: { entity: { id: "pay_00000000000001", invoice_id: null } } }));
    assert.deepEqual(e?.payment, { id: "pay_00000000000001", invoiceId: null });
    assert.equal(e?.subscription, null);
  });

  test("a payment it can't read doesn't hide the subscription", () => {
    const e = parseWebhookEvent(body("subscription.charged", { subscription: { entity: entity() }, payment: { entity: { id: 5 } } }));
    assert.equal(e?.subscription?.id, "sub_00000000000001");
    assert.equal(e?.payment, null);
  });

  test("junk is null, not an exception", () => {
    assert.equal(parseWebhookEvent("not json"), null);
    assert.equal(parseWebhookEvent("{}"), null);
    assert.equal(parseWebhookEvent(JSON.stringify({ event: "subscription.activated" })), null);
  });

  test("handles the subscription events and payment.failed only", () => {
    for (const name of ["subscription.authenticated", "subscription.activated", "subscription.charged", "subscription.pending", "subscription.halted", "subscription.cancelled", "subscription.completed", "subscription.paused", "subscription.resumed", "payment.failed"]) {
      assert.ok(isHandledEvent(name), name);
    }
    assert.ok(!isHandledEvent("payment.captured"));
    assert.ok(!isHandledEvent("refund.processed"));
  });
});

describe("event → billing state", () => {
  test("activated / charged: Pro, with the period end and billing period", () => {
    const s = stateFromSnapshot(snapshot(), null, plans);
    assert.equal(s.plan, "pro");
    assert.equal(s.status, "active");
    assert.equal(s.interval, "monthly");
    assert.equal(s.currentPeriodEnd?.getTime(), periodEnd * 1000);
    assert.equal(s.cancelAtPeriodEnd, false);
  });

  test("pending keeps Pro; halted drops to Free", () => {
    assert.equal(stateFromSnapshot(snapshot({ status: "pending" }), null, plans).plan, "pro");
    assert.equal(stateFromSnapshot(snapshot({ status: "halted" }), null, plans).plan, "free");
  });

  test("a scheduled cancellation is remembered while active, and cleared once it ends", () => {
    const previous = { interval: "monthly" as const, currentPeriodEnd: null, cancelAtPeriodEnd: true };
    assert.equal(stateFromSnapshot(snapshot({ status: "active" }), previous, plans).cancelAtPeriodEnd, true);
    const ended = stateFromSnapshot(snapshot({ status: "cancelled" }), previous, plans);
    assert.equal(ended.cancelAtPeriodEnd, false);
    assert.equal(ended.plan, "free");
  });

  test("the billing period follows the plan id, or keeps what was stored", () => {
    assert.equal(stateFromSnapshot(snapshot({ planId: "plan_yearly01" }), null, plans).interval, "yearly");
    assert.equal(stateFromSnapshot(snapshot({ planId: "plan_unknown" }), { interval: "yearly", currentPeriodEnd: null, cancelAtPeriodEnd: false }, plans).interval, "yearly");
  });

  test("a missing period end keeps the stored one", () => {
    const stored = new Date("2027-01-01T00:00:00Z");
    assert.equal(stateFromSnapshot(snapshot({ currentEnd: null }), { interval: null, currentPeriodEnd: stored, cancelAtPeriodEnd: false }, plans).currentPeriodEnd, stored);
  });
});

describe("out-of-order deliveries", () => {
  test("an older event than the last applied one is skipped; the same second is applied", () => {
    assert.equal(isCurrentEvent(null, 100), true);
    assert.equal(isCurrentEvent(100, 101), true);
    assert.equal(isCurrentEvent(100, 100), true);
    assert.equal(isCurrentEvent(100, 99), false);
  });
});

describe("finding the workspace from notes (fallback)", () => {
  test("only for a subscription this app created, in the same mode, for one of our plans", () => {
    assert.equal(workspaceFromNotes(snapshot(), "test", plans), "ws-1");
    assert.equal(workspaceFromNotes(snapshot(), "live", plans), null, "a test subscription under live keys");
    assert.equal(workspaceFromNotes(snapshot(), null, plans), null);
    assert.equal(workspaceFromNotes(snapshot({ notes: { workspaceId: "ws-1", mode: "test" } }), "test", plans), null, "no source marker");
    assert.equal(workspaceFromNotes(snapshot({ planId: "plan_unknown" }), "test", plans), null, "someone else's plan");
    assert.equal(workspaceFromNotes(snapshot({ notes: { source: NOTES_SOURCE, mode: "test" } }), "test", plans), null);
    assert.equal(workspaceFromNotes(snapshot({ notes: { workspaceId: "x".repeat(101), source: NOTES_SOURCE, mode: "test" } }), "test", plans), null);
  });

  test("never over a subscription that can still be charged", () => {
    assert.equal(mayAdoptSubscription(null, "test"), true);
    assert.equal(mayAdoptSubscription(record({ subscriptionId: null }), "test"), true);
    assert.equal(mayAdoptSubscription(record({ status: "created" }), "test"), true);
    assert.equal(mayAdoptSubscription(record({ status: "halted" }), "test"), true);
    assert.equal(mayAdoptSubscription(record({ status: "active" }), "test"), false);
    assert.equal(mayAdoptSubscription(record({ status: "pending" }), "test"), false);
    assert.equal(mayAdoptSubscription(record({ status: "active", mode: "test" }), "live"), true, "a test subscription doesn't count under live keys");
  });
});

describe("what the Billing page shows", () => {
  const now = new Date("2026-01-15T00:00:00Z");

  test("no record, or one from the other mode, is Free", () => {
    assert.deepEqual(billingViewOf(null, "live", now), FREE_VIEW);
    assert.deepEqual(billingViewOf(record({ mode: "test" }), "live", now), FREE_VIEW);
  });

  test("an active subscription is Pro with its period end", () => {
    const view = billingViewOf(record(), "test", now);
    assert.equal(view.plan, "pro");
    assert.equal(view.status, "active");
    assert.equal(view.currentPeriodEnd, "2026-02-01T00:00:00.000Z");
  });

  test("cancelled at the period end: Pro until then, Free after it even before the webhook", () => {
    const cancelled = record({ cancelAtPeriodEnd: true });
    assert.equal(billingViewOf(cancelled, "test", now).plan, "pro");
    assert.equal(billingViewOf(cancelled, "test", now).cancelAtPeriodEnd, true);
    const after = billingViewOf(cancelled, "test", new Date("2026-02-02T00:00:00Z"));
    assert.equal(after.plan, "free");
    assert.equal(after.status, "cancelled");
    assert.equal(after.cancelAtPeriodEnd, false);
  });

  test("keys removed: the stored state still shows", () => {
    assert.equal(billingViewOf(record(), null, now).plan, "pro");
  });

  test("upgrade only from Free; cancel only an uncancelled Pro", () => {
    const view = (v: Partial<BillingView>): BillingView => ({ ...FREE_VIEW, ...v });
    assert.equal(canStartCheckout(view({})), true);
    assert.equal(canStartCheckout(view({ status: "created" })), true, "an unfinished checkout can be resumed");
    assert.equal(canStartCheckout(view({ status: "halted" })), true);
    assert.equal(canStartCheckout(view({ plan: "pro", status: "active" })), false, "no second, double-charging subscription");
    assert.equal(canStartCheckout(view({ plan: "pro", status: "pending" })), false);
    assert.equal(canCancel(view({ plan: "pro", status: "active" })), true);
    assert.equal(canCancel(view({ plan: "pro", status: "active", cancelAtPeriodEnd: true })), false);
    assert.equal(canCancel(view({ status: "cancelled" })), false);
  });
});
