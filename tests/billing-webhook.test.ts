import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, test } from "node:test";
import { NOTES_SOURCE } from "../server/billing/config.ts";
import type { BillingRef } from "../server/billing/state.ts";
import { eventKey, handleWebhook, type StateChange, type WebhookDeps } from "../server/billing/webhook.ts";

const SECRET = "webhook-secret-for-tests";
const plans = { monthly: "plan_monthly1", yearly: "plan_yearly01" };
const sign = (body: string, secret = SECRET) => createHmac("sha256", secret).update(body).digest("hex");

function subscription(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub_00000000000001",
    entity: "subscription",
    plan_id: "plan_monthly1",
    status: "active",
    current_end: 1769904000,
    notes: { workspaceId: "ws-1", source: NOTES_SOURCE, mode: "test" },
    ...overrides,
  };
}

function eventBody(event: string, createdAt: number, sub: Record<string, unknown> | null = subscription(), payment?: Record<string, unknown>) {
  const payload: Record<string, unknown> = {};
  if (sub) payload.subscription = { entity: sub };
  if (payment) payload.payment = { entity: payment };
  return JSON.stringify({ entity: "event", account_id: "acc_00000000000001", event, contains: Object.keys(payload), payload, created_at: createdAt });
}

/** An in-memory stand-in for the billing collections, with the repository's update rules. */
function store(initial: (BillingRef & { lastEventAt?: number | null })[] = [], workspaces = ["ws-1", "ws-2"]) {
  const records = new Map(initial.map((r) => [r.workspaceId, { lastEventAt: null as number | null, ...r }]));
  const events = new Set<string>();
  const audits: string[] = [];
  const applied: StateChange[] = [];
  let failNextApply = false;
  let invoices: Record<string, string> = {};

  const deps: WebhookDeps = {
    webhookSecret: SECRET,
    mode: "test",
    plans,
    async claimEvent(id) {
      if (events.has(id)) return false;
      events.add(id);
      return true;
    },
    async releaseEvent(id) {
      events.delete(id);
    },
    async findBySubscription(id) {
      return [...records.values()].find((r) => r.subscriptionId === id) ?? null;
    },
    async findWorkspace(id) {
      return { exists: workspaces.includes(id), billing: records.get(id) ?? null };
    },
    async applyState(workspaceId, change) {
      if (failNextApply) {
        failNextApply = false;
        throw new Error("database unreachable");
      }
      const current = records.get(workspaceId) ?? null;
      const adopting = change.expected !== change.subscriptionId;
      if (adopting) {
        if ((current?.subscriptionId ?? null) !== change.expected) return false;
      } else if (!current || current.subscriptionId !== change.subscriptionId || (current.lastEventAt !== null && current.lastEventAt > change.eventAt)) {
        return false;
      }
      records.set(workspaceId, {
        workspaceId,
        subscriptionId: change.subscriptionId,
        status: change.state.status,
        mode: adopting ? change.mode : (current?.mode ?? change.mode),
        interval: change.state.interval,
        currentPeriodEnd: change.state.currentPeriodEnd,
        cancelAtPeriodEnd: change.state.cancelAtPeriodEnd,
        lastEventAt: change.eventAt,
      });
      applied.push(change);
      return true;
    },
    async subscriptionForInvoice(id) {
      return invoices[id] ?? null;
    },
    async audit(kind, workspaceId, detail) {
      audits.push(`${kind} ${workspaceId} ${detail}`);
    },
  };

  return {
    deps,
    records,
    events,
    audits,
    applied,
    failNextApply: () => (failNextApply = true),
    setInvoices: (map: Record<string, string>) => (invoices = map),
  };
}

const known = (overrides: Partial<BillingRef> = {}): BillingRef => ({
  workspaceId: "ws-1",
  subscriptionId: "sub_00000000000001",
  status: "created",
  mode: "test",
  interval: "monthly",
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  ...overrides,
});

async function deliver(deps: WebhookDeps, body: string, eventId: string | null = "evt_1", signature: string | null = sign(body)) {
  return handleWebhook(deps, { rawBody: body, signature, eventId });
}

describe("webhook signature gate", () => {
  test("a missing, wrong or tampered signature is 400 and changes nothing", async () => {
    const s = store([known()]);
    const body = eventBody("subscription.activated", 100);
    assert.deepEqual(await deliver(s.deps, body, "evt_1", null), { status: 400 });
    assert.deepEqual(await deliver(s.deps, body, "evt_1", sign(body, "another-secret")), { status: 400 });
    assert.deepEqual(await deliver(s.deps, body.replace("plan_monthly1", "plan_yearly01"), "evt_1", sign(body)), { status: 400 });
    assert.equal(s.events.size, 0, "nothing claimed");
    assert.equal(s.records.get("ws-1")?.status, "created");
  });

  test("no webhook secret configured: everything is refused", async () => {
    const s = store([known()]);
    const body = eventBody("subscription.activated", 100);
    assert.deepEqual(await handleWebhook({ ...s.deps, webhookSecret: undefined }, { rawBody: body, signature: sign(body), eventId: "evt_1" }), { status: 400 });
  });
});

describe("webhook events", () => {
  test("activated makes the stored subscription Pro and logs it", async () => {
    const s = store([known()]);
    const result = await deliver(s.deps, eventBody("subscription.activated", 100));
    assert.deepEqual(result, { status: 200, note: "applied" });
    const r = s.records.get("ws-1");
    assert.equal(r?.status, "active");
    assert.equal(r?.currentPeriodEnd?.toISOString(), "2026-02-01T00:00:00.000Z");
    assert.equal(s.audits.length, 1);
    assert.match(s.audits[0], /^billing\.webhook ws-1 subscription\.activated sub_00000000000001: active$/);
  });

  test("the same event id twice is handled once (idempotent)", async () => {
    const s = store([known()]);
    const body = eventBody("subscription.charged", 100);
    assert.deepEqual(await deliver(s.deps, body, "evt_dup"), { status: 200, note: "applied" });
    assert.deepEqual(await deliver(s.deps, body, "evt_dup"), { status: 200, note: "duplicate" });
    assert.equal(s.applied.length, 1);
    assert.equal(s.audits.length, 1);
  });

  test("without an event id, a retry is recognised by its body", async () => {
    const s = store([known()]);
    const body = eventBody("subscription.charged", 100);
    assert.equal((await deliver(s.deps, body, null)).status, 200);
    assert.deepEqual(await deliver(s.deps, body, null), { status: 200, note: "duplicate" });
    assert.equal(eventKey(null, body), eventKey("not a valid id!", body));
    assert.notEqual(eventKey(null, body), eventKey(null, `${body} `));
  });

  test("a failure releases the event, so Razorpay's retry is processed", async () => {
    const s = store([known()]);
    const body = eventBody("subscription.activated", 100);
    s.failNextApply();
    const failed = await deliver(s.deps, body, "evt_retry");
    assert.equal(failed.status, 500);
    assert.equal(s.events.has("evt_retry"), false);
    assert.deepEqual(await deliver(s.deps, body, "evt_retry"), { status: 200, note: "applied" });
    assert.equal(s.records.get("ws-1")?.status, "active");
  });

  test("an older event delivered late doesn't undo a newer one", async () => {
    const s = store([known()]);
    await deliver(s.deps, eventBody("subscription.halted", 200, subscription({ status: "halted" })), "evt_new");
    const late = await deliver(s.deps, eventBody("subscription.activated", 150), "evt_old");
    assert.deepEqual(late, { status: 200, note: "stale" });
    assert.equal(s.records.get("ws-1")?.status, "halted");
  });

  test("cancelled clears a scheduled cancellation and ends Pro", async () => {
    const s = store([known({ status: "active", cancelAtPeriodEnd: true })]);
    await deliver(s.deps, eventBody("subscription.cancelled", 300, subscription({ status: "cancelled" })));
    const r = s.records.get("ws-1");
    assert.equal(r?.status, "cancelled");
    assert.equal(r?.cancelAtPeriodEnd, false);
  });

  test("events it doesn't handle, or can't read, are 200 and dropped", async () => {
    const s = store([known()]);
    const captured = JSON.stringify({ event: "payment.captured", created_at: 1, payload: {} });
    assert.deepEqual(await deliver(s.deps, captured), { status: 200, note: "not handled" });
    assert.deepEqual(await deliver(s.deps, "[]"), { status: 200, note: "unreadable" });
    assert.equal(s.events.size, 0);
  });
});

describe("finding the workspace", () => {
  test("an unknown subscription without our notes is ignored", async () => {
    const s = store([]);
    const foreign = subscription({ id: "sub_00000000000009", notes: [] });
    assert.deepEqual(await deliver(s.deps, eventBody("subscription.activated", 100, foreign)), { status: 200, note: "unknown subscription" });
    assert.equal(s.records.size, 0);
  });

  test("a subscription this app created is matched by its notes when the record doesn't have it", async () => {
    const s = store([]);
    assert.deepEqual(await deliver(s.deps, eventBody("subscription.activated", 100)), { status: 200, note: "applied" });
    assert.equal(s.records.get("ws-1")?.subscriptionId, "sub_00000000000001");
    assert.equal(s.records.get("ws-1")?.mode, "test");
  });

  test("notes never move a workspace off a subscription that's still being paid", async () => {
    const s = store([known({ subscriptionId: "sub_00000000000002", status: "active" })]);
    const result = await deliver(s.deps, eventBody("subscription.activated", 100));
    assert.deepEqual(result, { status: 200, note: "another subscription is current" });
    assert.equal(s.records.get("ws-1")?.subscriptionId, "sub_00000000000002");
    assert.match(s.audits[0], /ignored/, "logged for the owner to refund");
  });

  test("notes for a deleted workspace, the other mode or another plan are ignored", async () => {
    const s = store([], []);
    assert.deepEqual(await deliver(s.deps, eventBody("subscription.activated", 100), "evt_a"), { status: 200, note: "workspace gone" });
    const live = store([]);
    assert.deepEqual(await handleWebhook({ ...live.deps, mode: "live" }, { rawBody: eventBody("subscription.activated", 100), signature: sign(eventBody("subscription.activated", 100)), eventId: "evt_b" }), {
      status: 200,
      note: "unknown subscription",
    });
    const other = store([]);
    assert.deepEqual(await deliver(other.deps, eventBody("subscription.activated", 100, subscription({ plan_id: "plan_other" })), "evt_c"), {
      status: 200,
      note: "unknown subscription",
    });
  });
});

describe("payment.failed", () => {
  test("is logged against the workspace through the invoice's subscription", async () => {
    const s = store([known({ status: "active" })]);
    s.setInvoices({ inv_00000000000001: "sub_00000000000001" });
    const body = eventBody("payment.failed", 100, null, { id: "pay_00000000000001", invoice_id: "inv_00000000000001" });
    assert.deepEqual(await deliver(s.deps, body), { status: 200, note: "recorded" });
    assert.match(s.audits[0], /^billing\.payment_failed ws-1 pay_00000000000001 on sub_00000000000001$/);
    assert.equal(s.records.get("ws-1")?.status, "active", "state changes come from subscription events");
  });

  test("a payment that isn't for a subscription is ignored", async () => {
    const s = store([known()]);
    const body = eventBody("payment.failed", 100, null, { id: "pay_00000000000001", invoice_id: null });
    assert.deepEqual(await deliver(s.deps, body), { status: 200, note: "not a subscription payment" });
    assert.equal(s.audits.length, 0);
  });
});
