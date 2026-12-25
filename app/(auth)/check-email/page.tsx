import type { Metadata } from "next";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { PendingEmailLine } from "@/components/auth/pending-email-line";
import { SendAgainForm } from "@/components/auth/send-again-form";
import { checkEmailReason } from "@/lib/auth-forms";
import { EMAIL_TOKEN_TTL_MS } from "@/server/auth/email-tokens";
import { flags } from "@/server/env";

export const metadata: Metadata = { title: "Check your email", robots: { index: false, follow: false } };

function hours(ms: number): string {
  const h = Math.round(ms / 3_600_000);
  return h === 1 ? "1 hour" : `${h} hours`;
}

/**
 * After the sign-up form or "forgot password". Says the same thing whether
 * or not the address has an account (the email itself tells the owner
 * which), and offers to send the link again, rate-limited on the server.
 */
export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const reason = checkEmailReason(params.for);
  const emailOn = flags.email();

  return (
    <div>
      <span className="flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent-text">
        <MailCheck className="size-5" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl">Check your email</h1>
      {reason === "reset" ? (
        <p className="mt-2 text-ink-2">
          If there&apos;s an account for that address, we&apos;ve sent it a link to choose a new password. The link works for{" "}
          {hours(EMAIL_TOKEN_TTL_MS["reset-password"])} and only once.
        </p>
      ) : (
        <p className="mt-2 text-ink-2">
          We&apos;ve sent a link to confirm your email address. Open it to finish creating your account: it works for{" "}
          {hours(EMAIL_TOKEN_TTL_MS["verify-email"])}. If that address already has an account, the email explains how to sign in
          instead.
        </p>
      )}
      <PendingEmailLine />

      <div className="mt-8 rounded-xl border border-line bg-surface p-4">
        <h2 className="text-sm font-semibold">Nothing arrived?</h2>
        <p className="mt-1 mb-4 text-sm text-ink-2">
          It can take a minute or two. Check your spam or promotions folder, and that the address is right. Then send it again.
        </p>
        <SendAgainForm kind={reason === "reset" ? "reset" : "verify"} enabled={emailOn} />
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-6 text-sm text-ink-2">
        <Link href="/login" className="font-medium text-accent-text underline-offset-2 hover:underline">
          Back to sign in
        </Link>
        {reason === "signup" ? (
          <Link href="/signup" className="text-ink-2 underline-offset-2 hover:underline">
            Used the wrong address? Sign up again
          </Link>
        ) : null}
      </div>
    </div>
  );
}
