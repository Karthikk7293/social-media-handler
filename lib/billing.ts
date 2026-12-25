/**
 * Pro billing: the types, rules and labels both the server and the Billing
 * page use. Pure, browser-safe data (relative .ts imports only), so node:test
 * can load it and client components can use it. Razorpay calls, signatures
 * and the database live in server/billing/ and server/services/billing.ts.
 */
import { PLANS, formatPrice, yearlySavingPercent } from "./pricing.ts";

/** Razorpay Checkout's script. Loaded only when someone clicks Upgrade (lib/security-headers.ts allows it). */
export const RAZORPAY_CHECKOUT_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

export type BillingInterval = "monthly" | "yearly";
export const BILLING_INTERVALS: readonly BillingInterval[] = ["monthly", "yearly"];

export function isBillingInterval(value: unknown): value is BillingInterval {
  return value === "monthly" || value === "yearly";
}

/** Razorpay's subscription states (https://razorpay.com/docs/payments/subscriptions/states/). */
export const SUBSCRIPTION_STATUSES = [
  "created",
  "authenticated",
  "active",
  "pending",
  "halted",
  "cancelled",
  "completed",
  "expired",
  "paused",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export function isSubscriptionStatus(value: unknown): value is SubscriptionStatus {
  return typeof value === "string" && (SUBSCRIPTION_STATUSES as readonly string[]).includes(value);
}

/** "none": the workspace never subscribed (or only with the other Razorpay mode's keys). */
export type BillingStatus = "none" | SubscriptionStatus;
export type BillingPlan = "free" | "pro";

/**
 * Pro while Razorpay can charge the subscription: authorised, active, or
 * retrying a failed charge (Pro stays on during retries). Everything else is
 * Free: never paid, retries exhausted (halted), paused, ended.
 */
const PRO_STATUSES: readonly BillingStatus[] = ["authenticated", "active", "pending"];

export function planForStatus(status: BillingStatus): BillingPlan {
  return PRO_STATUSES.includes(status) ? "pro" : "free";
}

/** What the Billing page shows about the workspace. */
export interface BillingView {
  plan: BillingPlan;
  status: BillingStatus;
  interval: BillingInterval | null;
  /** ISO time the paid period ends (Razorpay's current_end), if known. */
  currentPeriodEnd: string | null;
  /** Cancelled by the user: Pro stays until currentPeriodEnd and doesn't renew. */
  cancelAtPeriodEnd: boolean;
}

export const FREE_VIEW: BillingView = { plan: "free", status: "none", interval: null, currentPeriodEnd: null, cancelAtPeriodEnd: false };

/** A new checkout would charge twice: refuse it while a subscription can still be charged. */
export function canStartCheckout(view: BillingView): boolean {
  return planForStatus(view.status) === "free";
}

/** Cancelling makes sense while the subscription can still be charged and isn't already set to end. */
export function canCancel(view: BillingView): boolean {
  return planForStatus(view.status) === "pro" && !view.cancelAtPeriodEnd;
}

/** Statuses as words, so status is never shown by colour alone. */
export const STATUS_LABELS: Record<BillingStatus, string> = {
  none: "Free",
  created: "Checkout not finished",
  authenticated: "Starting",
  active: "Active",
  pending: "Payment retrying",
  halted: "Payment failed",
  cancelled: "Cancelled",
  completed: "Ended",
  expired: "Expired",
  paused: "Paused",
};

export const INTERVAL_LABELS: Record<BillingInterval, string> = { monthly: "Monthly", yearly: "Yearly" };

/** Options the server hands the browser to open Checkout. Public values only: a key id is public by design. */
export interface CheckoutOptions {
  key: string;
  subscription_id: string;
  name: string;
  description: string;
  prefill: { name?: string; email?: string };
  theme: { color: string };
}

/** What Checkout's success handler receives for a subscription; the server verifies it. */
export interface CheckoutSuccess {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
}

export interface ProPriceOption {
  interval: BillingInterval;
  /** Whole rupees charged per billing period. */
  amount: number;
  /** "₹1,299 a month" / "₹11,988 a year" */
  label: string;
  /** "Billed monthly" / "₹999 a month, billed yearly. Save 23%" */
  note: string;
}

/** Pro's INR prices from lib/pricing.ts, the figures the Razorpay plans must match. */
export function proPriceOptions(): Record<BillingInterval, ProPriceOption> | null {
  const price = PLANS.find((p) => p.id === "pro")?.price?.INR;
  if (!price) return null;
  const saving = yearlySavingPercent(price);
  const yearlyTotal = price.yearly * 12;
  return {
    monthly: { interval: "monthly", amount: price.monthly, label: `${formatPrice(price.monthly, "INR")} a month`, note: "Billed monthly" },
    yearly: {
      interval: "yearly",
      amount: yearlyTotal,
      label: `${formatPrice(yearlyTotal, "INR")} a year`,
      note: `${formatPrice(price.yearly, "INR")} a month, billed yearly${saving > 0 ? `. Save ${saving}%` : ""}`,
    },
  };
}

/** "Jan 26, 2027", in India time (Pro is billed in rupees). */
export function formatBillingDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Kolkata" });
}
