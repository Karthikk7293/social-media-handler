import { BILLING_FAQ, type FaqItem } from "@/lib/faq";
import { PLANS } from "@/lib/pricing";

const free = PLANS.find((p) => p.id === "free");
const freeIncludes = new Intl.ListFormat("en", { type: "conjunction" }).format(
  (free?.highlights ?? []).map((h) => h.charAt(0).toLowerCase() + h.slice(1)),
);

/** Billing questions for /pricing: paying for Pro (shared with /faq), then what the plans include. */
export const PRICING_FAQ: FaqItem[] = [
  ...BILLING_FAQ,
  {
    q: "Can I change plans later?",
    a: "Yes. Upgrade to Pro on the Billing page whenever you like. To go back to Free, cancel Pro: it stays on until the end of the period you've paid for. For Enterprise, contact support.",
  },
  {
    q: "What counts as a social account?",
    a: "Each Instagram account, Facebook Page, YouTube channel or X account you connect counts as one. Two Instagram accounts and a Facebook Page are three social accounts.",
  },
  {
    q: "Why isn't posting to X in the Free plan?",
    a: "X charges for its API on every request, including each post, while Instagram, Facebook and YouTube don't. So posting to X comes with Pro and Enterprise.",
  },
  {
    q: "What does the Free plan include?",
    a: `Free includes ${freeIncludes}. It also has the composer with per-platform text and previews, the content calendar, and Reels and Shorts.`,
  },
  {
    q: "What's different about Enterprise?",
    a: "Enterprise is for agencies and brands with many accounts and people: unlimited accounts and analytics history, priority support and onboarding. Team members with roles, approvals and single sign-on are still being built and are marked Soon in the table. Tell us what you need and we'll price it for your team.",
  },
  {
    q: "Can I run it myself instead?",
    a: "Yes. The app is open source, so you can run your own copy on the free plans of Vercel, MongoDB Atlas, Cloudinary and Upstash, without any plan from us.",
  },
];
