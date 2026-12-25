import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CircleAlert, Settings } from "lucide-react";
import { GoogleMark } from "@/components/auth/google-mark";
import { buttonClass } from "@/components/ui/button";
import { getSessionUser } from "@/server/auth/session";
import { safeReturnTo } from "@/server/auth/return-to";
import { flags } from "@/server/env";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

const ERRORS: Record<string, string> = {
  denied: "Sign-in was cancelled at Google.",
  state: "That sign-in link expired or was opened in another browser. Please try again.",
  not_allowed: "This Google account isn't allowed to use this workspace.",
  unverified: "This Google account's email address isn't verified.",
  failed: "Google sign-in didn't complete. Please try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeReturnTo(typeof params.next === "string" ? params.next : null);
  const authOn = flags.auth();

  if (authOn && (await getSessionUser())) redirect(next);

  const errorKey = typeof params.error === "string" ? params.error : null;
  const error = errorKey ? (ERRORS[errorKey] ?? ERRORS.failed) : null;

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Sign in</h1>

      {authOn ? (
        <>
          <p className="mt-2 text-ink-2">Sign in with the Google account this workspace belongs to.</p>
          {error ? (
            <p role="alert" className="mt-6 flex gap-2 rounded-lg border border-bad/20 bg-bad-soft p-3 text-sm text-bad">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {error}
            </p>
          ) : null}
          <a
            href={`/api/auth/google?next=${encodeURIComponent(next)}`}
            className={buttonClass("secondary", "md", "mt-6 h-11 w-full gap-3 text-[15px] shadow-xs hover:border-line-strong")}
          >
            <GoogleMark />
            Continue with Google
          </a>
          <p className="mt-3 text-xs text-ink-3">Only email addresses the owner has allowed can sign in.</p>
        </>
      ) : (
        <>
          <p className="mt-2 text-ink-2">
            Sign-in isn&apos;t set up yet, so this is an open demo workspace with sample data. Nothing you do in it is saved or
            posted.
          </p>
          <Link href="/dashboard" className={buttonClass("primary", "md", "mt-6 h-11 w-full")}>
            Open the demo
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <Link href="/settings" className={buttonClass("secondary", "md", "mt-2 h-11 w-full")}>
            <Settings className="size-4" aria-hidden />
            See what&apos;s needed to go live
          </Link>
        </>
      )}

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

      <p className="mt-10 border-t border-line pt-6 text-sm text-ink-2">
        New here?{" "}
        <Link href="/signup" className="font-medium text-accent-text underline-offset-2 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
