import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CircleAlert } from "lucide-react";
import { Logo } from "@/components/shell/logo";
import { buttonClass } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth/session";
import { safeReturnTo } from "@/lib/auth/return-to";
import { flags } from "@/lib/env";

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
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 inline-flex">
          <Logo />
        </Link>
        <div className="rounded-xl border border-line bg-surface p-6">
          <h1 className="text-xl font-semibold tracking-tight">Sign in</h1>

          {authOn ? (
            <>
              <p className="mt-1 text-sm text-ink-2">Use the Google account this workspace belongs to.</p>
              {error ? (
                <p role="alert" className="mt-4 flex gap-2 rounded-lg bg-bad-soft p-3 text-sm text-bad">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {error}
                </p>
              ) : null}
              <a href={`/api/auth/google?next=${encodeURIComponent(next)}`} className={buttonClass("primary", "md", "mt-5 w-full")}>
                <svg viewBox="0 0 24 24" aria-hidden className="size-4">
                  <path fill="#fff" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" />
                  <path fill="#fff" opacity=".85" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" />
                  <path fill="#fff" opacity=".7" d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9z" />
                  <path fill="#fff" opacity=".85" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5l3.3 2.6C7.2 7.8 9.4 6 12 6z" />
                </svg>
                Continue with Google
              </a>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-ink-2">
                Sign-in isn&apos;t set up yet, so this is an open demo workspace with sample data. Nothing you do in it is saved or
                posted.
              </p>
              <Link href="/dashboard" className={buttonClass("primary", "md", "mt-5 w-full")}>
                Open the demo
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link href="/settings" className={buttonClass("ghost", "md", "mt-2 w-full")}>
                See what&apos;s needed to go live
              </Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
