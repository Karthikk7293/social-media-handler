import type { Metadata } from "next";
import { SignupForm } from "@/components/auth/signup-form";
import { flags } from "@/server/env";
import { planById } from "@/lib/pricing";
import { waitlistEnabled } from "@/server/services/waitlist";
import { ACCOUNT_RANGES, DEFAULT_PLAN, HONEYPOT_FIELD } from "@/lib/waitlist-schema";

export const metadata: Metadata = {
  title: "Get early access",
  description: "Join the early-access list. Accounts open in stages, and nothing is charged.",
  robots: { index: false, follow: false },
};

/**
 * The early-access list. Sign-in is invite-only for now, so this only
 * collects who to email when accounts open; it never grants access.
 */
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const plan = planById(typeof params.plan === "string" ? params.plan : null)?.id ?? DEFAULT_PLAN;

  return (
    <SignupForm
      // A new ?plan= (from the pricing page) starts the form afresh with that plan.
      key={plan}
      defaultPlan={plan}
      accountRanges={ACCOUNT_RANGES}
      honeypotName={HONEYPOT_FIELD}
      saving={waitlistEnabled()}
      // Live: "Try the demo" sets the demo cookie. Not live: the whole app is the open demo.
      demoHref={flags.live() ? "/demo" : "/dashboard"}
    />
  );
}
