import type { FaqItem } from "@/lib/faq";
import { PLANS } from "@/lib/pricing";

const free = PLANS.find((p) => p.id === "free");
const freeIncludes = new Intl.ListFormat("en", { type: "conjunction" }).format(
  (free?.highlights ?? []).map((h) => h.charAt(0).toLowerCase() + h.slice(1)),
);

/** Billing questions for /pricing. Honest about billing not being live yet. */
export const PRICING_FAQ: FaqItem[] = [
  {
    q: "Will I be charged when I pick a plan?",
    a: "No. Billing isn't live yet. Everyone starts on Free with every feature open, because plan limits aren't enforced yet, and choosing Pro just signs you up. The prices here are what we plan to charge, and we'll show you the terms and the final price before anything is ever charged.",
  },
  {
    q: "Can I change plans later?",
    a: "Yes. Once billing is live you'll be able to move between Free, Pro and Enterprise, and between monthly and yearly billing, whenever you need to.",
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
    q: "Do prices include tax?",
    a: "No. Prices exclude applicable taxes, such as GST or VAT, which will be added where they apply once billing is live.",
  },
  {
    q: "Can I run it myself instead?",
    a: "Yes. The app is open source, so you can run your own copy on the free plans of Vercel, MongoDB Atlas, Cloudinary and Upstash, without any plan from us.",
  },
];
