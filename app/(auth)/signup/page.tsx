import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Info } from "lucide-react";
import { GoogleButton } from "@/components/auth/google-button";
import { OrDivider } from "@/components/auth/or-divider";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { buttonClass } from "@/components/ui/button";
import { planById } from "@/lib/pricing";
import { calendarDateIn, COUNTRIES, FEATURED_COUNTRIES, latestBirthDateFor, MIN_AGE } from "@/lib/profile";
import { legalInfo } from "@/lib/site";
import { safeReturnTo } from "@/server/auth/return-to";
import { getViewer } from "@/server/auth/viewer";
import { flags } from "@/server/env";

export const metadata: Metadata = {
  title: "Sign up",
  description: "Create your free Social Media Handler workspace with Google or with your email address.",
  robots: { index: false, follow: false },
};

const linkClass = "font-medium underline underline-offset-2";

/**
 * Sign-up is open to anyone 18 or older: with Google (the first sign-in
 * creates the workspace; /welcome then asks for the date of birth), or with
 * an email address and password (confirmed by an emailed link before the
 * first sign-in). Before the site's keys are set the page looks the same,
 * with the controls off and the reason under each: the email form also
 * waits for the email keys (Resend), Google doesn't.
 */
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeReturnTo(typeof params.next === "string" ? params.next : null);
  const plan = planById(typeof params.plan === "string" ? params.plan : null)?.id ?? "free";
  const live = flags.live();
  const emailOn = flags.email();

  if (live && (await getViewer())?.kind === "user") redirect(next);

  const planNote =
    plan === "pro" ? (
      "You start on Free. Once you're signed in (straight away with Google, after confirming your email otherwise), the Billing page lets you choose monthly or yearly billing for Pro. Nothing is charged until you pay there."
    ) : plan === "enterprise" ? (
      <>
        For Enterprise, sign up to try it, then{" "}
        <a href={legalInfo().contactHref} className={linkClass}>
          get in touch
        </a>{" "}
        about seats, roles and invoicing.
      </>
    ) : null;

  const offReason = !live
    ? "Sign-up turns on once this site's sign-in keys are added. Until then, try the interactive demo."
    : "Email sign-up turns on once this site's email keys are added. Until then, sign up with Google.";

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Create your workspace</h1>
      <p className="mt-2 text-ink-2">
        Sign up free with Google or with your email address. You get your own private workspace: nobody else can see your accounts,
        posts, analytics or inbox. You need to be {MIN_AGE} or older.
      </p>

      {planNote ? (
        <p className="mt-6 flex gap-2 rounded-lg border border-line bg-surface-2 p-3 text-sm text-ink-2">
          <Info className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
          <span>{planNote}</span>
        </p>
      ) : null}

      <GoogleButton label="Sign up with Google" next={next} enabled={live} />
      {live ? <p className="mt-3 text-xs text-ink-3">Free to start. You connect your social accounts afterwards, one at a time.</p> : null}

      <OrDivider />

      <SignUpForm
        lists={{ countries: COUNTRIES, featured: FEATURED_COUNTRIES }}
        maxDateOfBirth={latestBirthDateFor(calendarDateIn(new Date()))}
        enabled={emailOn}
        offReason={offReason}
      />

      <Link href="/demo" className={buttonClass("ghost", "md", "mt-4 h-11 w-full")}>
        See the interactive demo first
        <ArrowRight className="size-4" aria-hidden />
      </Link>

      <p className="mt-5 text-xs leading-relaxed text-ink-3">
        By continuing, you agree to the{" "}
        <Link href="/terms" className="font-medium text-ink-2 underline underline-offset-2 hover:text-ink">
          Terms of service
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="font-medium text-ink-2 underline underline-offset-2 hover:text-ink">
          Privacy policy
        </Link>
        , and confirm you&apos;re {MIN_AGE} or older.
      </p>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-6 text-sm text-ink-2">
        <p>
          Already have an account?{" "}
          <Link
            href={next === "/dashboard" ? "/login" : `/login?next=${encodeURIComponent(next)}`}
            className="font-medium text-accent-text underline-offset-2 hover:underline"
          >
            Sign in
          </Link>
        </p>
        {live ? null : (
          <Link href="/setup" className="text-xs text-ink-3 underline underline-offset-2 hover:text-ink">
            Site owner? Turn sign-in on
          </Link>
        )}
      </div>
    </div>
  );
}
