import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CircleAlert } from "lucide-react";
import { GoogleButton } from "@/components/auth/google-button";
import { OrDivider } from "@/components/auth/or-divider";
import { PasswordSignInForm } from "@/components/auth/password-sign-in-form";
import { buttonClass } from "@/components/ui/button";
import { MIN_AGE } from "@/lib/profile";
import { legalInfo } from "@/lib/site";
import { safeReturnTo } from "@/server/auth/return-to";
import { getViewer } from "@/server/auth/viewer";
import { flags } from "@/server/env";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

const linkClass = "font-medium underline underline-offset-2";

const ERRORS: Record<string, React.ReactNode> = {
  denied: "Sign-in was cancelled at Google.",
  state: "That sign-in link expired or was opened in another browser. Please try again.",
  unverified: "This Google account's email address isn't verified.",
  unavailable: "Google sign-in isn't switched on for this site yet.",
  failed: "Google sign-in didn't complete. Please try again.",
  underage: `You need to be ${MIN_AGE} or older to use Social Media Handler. We didn't keep your date of birth, and we deleted the new account.`,
};

/**
 * Sign in with Google, or with an email address and password. Sign-up is
 * open, so the Google button also creates a workspace on a first sign-in.
 * Before the site's sign-in keys are set the page looks the same, with both
 * switched off and the reason under each.
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeReturnTo(typeof params.next === "string" ? params.next : null);
  const live = flags.live();

  if (live && (await getViewer())?.kind === "user") redirect(next);

  const contactHref = legalInfo().contactHref;
  const errorKey = typeof params.error === "string" ? params.error : null;
  let error: React.ReactNode = null;
  if (errorKey === "disabled") {
    error = (
      <>
        This account is turned off.{" "}
        <a href={contactHref} className={linkClass}>
          Contact support
        </a>
        .
      </>
    );
  } else if (errorKey === "underage_kept") {
    error = (
      <>
        You need to be {MIN_AGE} or older to use Social Media Handler. We didn&apos;t keep your date of birth, and you&apos;ve been signed
        out. To have the account and its data deleted,{" "}
        <a href={contactHref} className={linkClass}>
          contact support
        </a>
        .
      </>
    );
  } else if (errorKey) {
    error = ERRORS[errorKey] ?? ERRORS.failed;
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Sign in</h1>
      <p className="mt-2 text-ink-2">Welcome back. Sign in to open your workspace.</p>

      {error ? (
        <p role="alert" className="mt-6 flex gap-2 rounded-lg border border-bad/20 bg-bad-soft p-3 text-sm text-bad">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}

      <GoogleButton label="Continue with Google" next={next} enabled={live} />
      {live ? <p className="mt-3 text-xs text-ink-3">New here? The same button creates your free workspace.</p> : null}

      <OrDivider />

      <PasswordSignInForm next={next} enabled={live} />

      <Link href="/demo" className={buttonClass("ghost", "md", "mt-4 h-11 w-full")}>
        Try the interactive demo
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
        .
      </p>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-6 text-sm text-ink-2">
        <p>
          New here?{" "}
          <Link
            href={next === "/dashboard" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`}
            className="font-medium text-accent-text underline-offset-2 hover:underline"
          >
            Create a free account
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
