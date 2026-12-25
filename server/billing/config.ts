/**
 * Which Razorpay setup is present and what it allows. Pure (no Next.js, no
 * process.env: server/env.ts passes the values in) so node:test covers it.
 */
import type { BillingInterval } from "../../lib/billing.ts";

/** Razorpay keys are either test keys (nothing is really charged) or live keys. */
export type RazorpayMode = "test" | "live";

/** The Razorpay plan id for each billing period that's configured. */
export type PlanIds = Partial<Record<BillingInterval, string>>;

export interface PaymentsSettings {
  /** flags.live(): sign-in and the database work, so there are workspaces to bill. */
  live: boolean;
  keyId: string | undefined;
  keySecret: string | undefined;
  webhookSecret: string | undefined;
  plans: PlanIds;
}

/** Test or live, from the key id's prefix (rzp_test_… / rzp_live_…). Null if it isn't a Razorpay key id. */
export function razorpayMode(keyId: string | undefined): RazorpayMode | null {
  if (!keyId) return null;
  if (/^rzp_test_[A-Za-z0-9]+$/.test(keyId)) return "test";
  if (/^rzp_live_[A-Za-z0-9]+$/.test(keyId)) return "live";
  return null;
}

/** Billing periods offered: those with a plan id, monthly first. */
export function availableIntervals(plans: PlanIds): BillingInterval[] {
  return (["monthly", "yearly"] as const).filter((interval) => Boolean(plans[interval]));
}

/** The Razorpay plan for a billing period, chosen on the server. Null when that period isn't configured. */
export function planIdFor(interval: BillingInterval, plans: PlanIds): string | null {
  return plans[interval] ?? null;
}

/** Which billing period a Razorpay plan id is, if it's one of ours. */
export function intervalForPlanId(planId: string | null | undefined, plans: PlanIds): BillingInterval | null {
  if (!planId) return null;
  return availableIntervals(plans).find((interval) => plans[interval] === planId) ?? null;
}

/**
 * Payments are on when the app is live and the key id, key secret, webhook
 * secret and at least one plan id are set. Anything less and the Billing
 * page shows its Demo badge with Upgrade switched off.
 */
export function paymentsReady(s: PaymentsSettings): boolean {
  return Boolean(s.live && razorpayMode(s.keyId) && s.keySecret && s.webhookSecret && availableIntervals(s.plans).length > 0);
}

/**
 * How many billing cycles a subscription runs for (Razorpay's total_count).
 * Ten years either way: within the 10 years Razorpay's subscription guide
 * allows charging for (its API allows up to 100). Cancelling stops it sooner.
 */
export const TOTAL_COUNT: Record<BillingInterval, number> = { monthly: 120, yearly: 10 };

/** Marks a subscription as created by this app (in its notes), for the webhook's fallback lookup. */
export const NOTES_SOURCE = "social-media-handler";
