/**
 * Plans shown on /pricing; /signup?plan= names the one picked. Pure data, safe anywhere.
 *
 * Sign-up is open and every workspace starts on Free. Pro is bought on
 * /billing through Razorpay Subscriptions, in INR: the Razorpay plans must
 * charge exactly the INR figures here (the Setup page checks them). USD is
 * shown for reference only. Plan limits aren't enforced yet. Change prices
 * here, and the Razorpay plans with them.
 */

export type PlanId = "free" | "pro" | "enterprise";
export type Currency = "USD" | "INR";
export type Billing = "monthly" | "yearly";

export const CURRENCIES: Currency[] = ["USD", "INR"];

/** Per-month price for each billing period. Yearly is billed as 12 × the yearly figure. */
export interface PlanPrice {
  monthly: number;
  yearly: number;
}

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  /** null = custom pricing (talk to us). */
  price: Record<Currency, PlanPrice> | null;
  /** The plan most people should pick; drawn with the accent border. */
  recommended?: boolean;
  cta: { label: string; href: string };
  /** Short bullets on the plan card. */
  highlights: string[];
}

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    tagline: "For trying it out on your own accounts.",
    price: { USD: { monthly: 0, yearly: 0 }, INR: { monthly: 0, yearly: 0 } },
    cta: { label: "Start free", href: "/signup?plan=free" },
    highlights: [
      "3 social accounts",
      "30 scheduled posts a month",
      "Analytics for the last 30 days",
      "A unified inbox with replies",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    tagline: "For creators and small teams who post every day.",
    price: { USD: { monthly: 19, yearly: 15 }, INR: { monthly: 1299, yearly: 999 } },
    recommended: true,
    // Signs a visitor up, then opens /billing?plan=pro to choose monthly or yearly and pay
    // (someone already signed in goes straight there: /signup sends them on to `next`).
    cta: { label: "Choose Pro", href: "/signup?plan=pro&next=%2Fbilling%3Fplan%3Dpro" },
    highlights: [
      "15 social accounts",
      "Unlimited scheduled posts",
      "Instagram and Facebook Stories",
      "One year of analytics and CSV/PDF reports",
      "Posting to X included",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    tagline: "For agencies and brands with many accounts and people.",
    price: null,
    // /signup?plan=enterprise shows how to contact us.
    cta: { label: "Talk to us", href: "/signup?plan=enterprise" },
    highlights: [
      "Unlimited social accounts",
      "Team members, roles and approvals",
      "Unlimited analytics history",
      "Priority support and onboarding",
    ],
  },
];

/** A cell: true/false for included, or a short text such as "15". */
export type FeatureValue = boolean | string;

export interface FeatureRow {
  label: string;
  /** One line of explanation, shown under the label. */
  hint?: string;
  /** Not built yet: shown with a "Soon" tag. */
  soon?: boolean;
  values: Record<PlanId, FeatureValue>;
}

export const FEATURE_TABLE: { group: string; rows: FeatureRow[] }[] = [
  {
    group: "Accounts",
    rows: [
      { label: "Social accounts", hint: "Instagram, Facebook Pages, YouTube and X", values: { free: "3", pro: "15", enterprise: "Unlimited" } },
      { label: "Several accounts per platform", values: { free: true, pro: true, enterprise: true } },
      { label: "Team members", soon: true, values: { free: "1", pro: "3", enterprise: "Unlimited" } },
    ],
  },
  {
    group: "Publishing",
    rows: [
      { label: "Composer with per-platform text and previews", values: { free: true, pro: true, enterprise: true } },
      { label: "Scheduled posts", values: { free: "30 / month", pro: "Unlimited", enterprise: "Unlimited" } },
      { label: "Content calendar with drag to reschedule", values: { free: true, pro: true, enterprise: true } },
      { label: "Instagram and Facebook Stories", values: { free: false, pro: true, enterprise: true } },
      { label: "Reels and YouTube Shorts", values: { free: true, pro: true, enterprise: true } },
      { label: "Posting to X", hint: "X charges for its API, so it isn't in the free plan", values: { free: false, pro: true, enterprise: true } },
      { label: "Bulk scheduling from CSV", soon: true, values: { free: false, pro: true, enterprise: true } },
      { label: "Approval workflow", soon: true, values: { free: false, pro: false, enterprise: true } },
    ],
  },
  {
    group: "Engagement",
    rows: [
      { label: "Unified inbox for comments, DMs and mentions", values: { free: true, pro: true, enterprise: true } },
      { label: "Reply from the right account", values: { free: true, pro: true, enterprise: true } },
    ],
  },
  {
    group: "Analytics",
    rows: [
      { label: "Dashboard and per-platform analytics", values: { free: true, pro: true, enterprise: true } },
      { label: "Analytics history", values: { free: "30 days", pro: "1 year", enterprise: "Unlimited" } },
      { label: "Reports with CSV and PDF export", values: { free: false, pro: true, enterprise: true } },
    ],
  },
  {
    group: "Security and support",
    rows: [
      { label: "Encrypted account tokens", values: { free: true, pro: true, enterprise: true } },
      { label: "Email support", values: { free: false, pro: true, enterprise: true } },
      { label: "Priority support and onboarding", values: { free: false, pro: false, enterprise: true } },
      { label: "Single sign-on (SSO)", soon: true, values: { free: false, pro: false, enterprise: true } },
    ],
  },
];

/** How much yearly billing saves against monthly, as a whole percentage (e.g. 21). */
export function yearlySavingPercent(price: PlanPrice): number {
  if (price.monthly <= 0) return 0;
  return Math.round((1 - price.yearly / price.monthly) * 100);
}

export function formatPrice(amount: number, currency: Currency): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function planById(id: string | null | undefined): Plan | null {
  return PLANS.find((p) => p.id === id) ?? null;
}
