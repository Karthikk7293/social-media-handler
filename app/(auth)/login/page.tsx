import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CircleAlert, Settings } from "lucide-react";
import { GoogleMark } from "@/components/auth/google-mark";
import { buttonClass } from "@/components/ui/button";
import { safeReturnTo } from "@/server/auth/return-to";
import { getViewer } from "@/server/auth/viewer";
import { flags } from "@/server/env";
import { legalInfo } from "@/lib/site";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

const linkClass = "font-medium underline underline-offset-2";

const ERRORS: Record<string, React.ReactNode> = {
  denied: "Sign-in was cancelled at Google.",
  state: "That sign-in link expired or was opened in another browser. Please try again.",
  not_allowed: (
    <>
      Sign-in is invite-only for now, and this Google account isn&apos;t on the list.{" "}
      <Link href="/signup" className={linkClass}>
        Get early access
      </Link>{" "}
      and we&apos;ll email you when it opens.
    </>
  ),
  unverified: "This Google account's email address isn't verified.",
  failed: "Google sign-in didn't complete. Please try again.",
};

/**
 * Sign in with Google (invite-only), or try the demo. While the app isn't
 * configured, there's nothing to sign in to: everyone gets the open demo.
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeReturnTo(typeof params.next === "string" ? params.next : null);
  const live = flags.live();

  if (live && (await getViewer())?.kind === "user") redirect(next);

  const errorKey = typeof params.error === "string" ? params.error : null;
  const error =
    errorKey === "disabled" ? (
      <>
        This account is turned off.{" "}
        <a href={legalInfo().contactHref} className={linkClass}>
          Contact support
        </a>
        .
      </>
    ) : errorKey ? (
      (ERRORS[errorKey] ?? ERRORS.failed)
    ) : null;

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Sign in</h1>

      {live ? (
        <>
          <p className="mt-2 text-ink-2">Sign in with Google. Everyone gets their own private workspace.</p>
          {error ? (
            <p role="alert" className="mt-6 flex gap-2 rounded-lg border border-bad/20 bg-bad-soft p-3 text-sm text-bad">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{error}</span>
            </p>
          ) : null}
          <a
            href={`/api/auth/google?next=${encodeURIComponent(next)}`}
            className={buttonClass("secondary", "md", "mt-6 h-11 w-full gap-3 text-[15px] shadow-xs hover:border-line-strong")}
          >
            <GoogleMark />
            Continue with Google
          </a>
          <p className="mt-3 text-xs text-ink-3">Sign-in is invite-only for now.</p>
          {/* A plain link, not <Link>: /demo sets a cookie, so it must only run when clicked, never on prefetch. */}
          <a href="/demo" className={buttonClass("ghost", "md", "mt-4 h-11 w-full")}>
            Try the demo
            <ArrowRight className="size-4" aria-hidden />
          </a>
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
          <Link href="/setup" className={buttonClass("secondary", "md", "mt-2 h-11 w-full")}>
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
          Get early access
        </Link>
      </p>
    </div>
  );
}
