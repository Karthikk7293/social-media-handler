import "server-only";
import { config } from "../env";
import { parseSubscription, type SubscriptionSnapshot } from "./state";

/**
 * The few Razorpay REST calls billing needs, with fetch and HTTP Basic auth
 * (key id and key secret). https://razorpay.com/docs/api/payments/subscriptions/
 * Errors carry Razorpay's status and error code only: never the keys, and
 * never Razorpay's raw text in front of a user.
 */

const API = "https://api.razorpay.com/v1";
/** Webhooks must answer within 5 seconds, so calls made while handling one give up sooner. */
const TIMEOUT_MS = 8_000;

export class RazorpayError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    readonly description: string | null,
  ) {
    super(`Razorpay answered ${status}${code ? ` (${code})` : ""}`);
    this.name = "RazorpayError";
  }
}

async function call(method: "GET" | "POST", path: string, body?: Record<string, unknown>, timeoutMs = TIMEOUT_MS): Promise<unknown> {
  const { razorpayKeyId, razorpayKeySecret } = config();
  if (!razorpayKeyId || !razorpayKeySecret) throw new Error("Razorpay keys aren't configured");

  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString("base64")}`,
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (json as { error?: { code?: unknown; description?: unknown } } | null)?.error;
    throw new RazorpayError(
      response.status,
      typeof error?.code === "string" ? error.code : null,
      typeof error?.description === "string" ? error.description.slice(0, 200) : null,
    );
  }
  return json;
}

function snapshotOrThrow(json: unknown): SubscriptionSnapshot {
  const snapshot = parseSubscription(json);
  if (!snapshot) throw new Error("Razorpay returned a subscription this app can't read");
  return snapshot;
}

/** POST /subscriptions. The plan (and so the amount) is chosen by the server; notes carry the workspace. */
export async function createSubscription(input: { planId: string; totalCount: number; notes: Record<string, string> }): Promise<SubscriptionSnapshot> {
  return snapshotOrThrow(
    await call("POST", "/subscriptions", {
      plan_id: input.planId,
      total_count: input.totalCount,
      quantity: 1,
      customer_notify: true,
      notes: input.notes,
    }),
  );
}

/** GET /subscriptions/:id */
export async function fetchSubscription(subscriptionId: string, timeoutMs?: number): Promise<SubscriptionSnapshot> {
  return snapshotOrThrow(await call("GET", `/subscriptions/${encodeURIComponent(subscriptionId)}`, undefined, timeoutMs));
}

/**
 * POST /subscriptions/:id/cancel. At the cycle end the status stays active
 * until the paid period ends; otherwise it's cancelled straight away.
 */
export async function cancelSubscription(subscriptionId: string, atCycleEnd: boolean): Promise<SubscriptionSnapshot> {
  return snapshotOrThrow(await call("POST", `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, { cancel_at_cycle_end: atCycleEnd }));
}

/** GET /invoices/:id → the subscription it was generated for, if any. */
export async function subscriptionIdForInvoice(invoiceId: string, timeoutMs?: number): Promise<string | null> {
  const json = (await call("GET", `/invoices/${encodeURIComponent(invoiceId)}`, undefined, timeoutMs)) as { subscription_id?: unknown } | null;
  return typeof json?.subscription_id === "string" ? json.subscription_id : null;
}

/** GET /plans/:id → amount in paise, currency and period, for the Setup page's price check. */
export async function fetchPlan(planId: string): Promise<{ amount: number; currency: string; period: string; interval: number } | null> {
  const json = (await call("GET", `/plans/${encodeURIComponent(planId)}`, undefined, 5_000)) as {
    period?: unknown;
    interval?: unknown;
    item?: { amount?: unknown; currency?: unknown };
  } | null;
  const amount = json?.item?.amount;
  const currency = json?.item?.currency;
  if (typeof amount !== "number" || typeof currency !== "string") return null;
  return { amount, currency, period: String(json?.period ?? ""), interval: Number(json?.interval ?? 1) };
}
