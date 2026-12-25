import type { Metadata } from "next";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { FormMessage } from "@/components/auth/form-message";
import { SendAgainForm } from "@/components/auth/send-again-form";
import { VerifyEmailForm } from "@/components/auth/verify-email-form";
import { parseEmailToken } from "@/server/auth/email-tokens";
import { flags } from "@/server/env";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false, follow: false } };

/**
 * Where the "confirm your email" link lands. Opening it changes nothing:
 * only submitting the form, with the sign-up password, uses the link (mail
 * scanners open links on their own).
 */
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const token = parseEmailToken(typeof params.token === "string" ? params.token : null);
  const emailOn = flags.email();

  return (
    <div>
      <span className="flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent-text">
        <MailCheck className="size-5" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl">Confirm your email</h1>
      {token ? (
        <>
          <p className="mt-2 mb-6 text-ink-2">Enter the password you signed up with to finish creating your account. You&apos;ll be signed in straight away.</p>
          <VerifyEmailForm token={token} emailEnabled={emailOn} />
        </>
      ) : (
        <>
          <FormMessage tone="error" className="mt-6">
            This link is incomplete. Open it straight from the email, or ask for a new one below.
          </FormMessage>
          <div className="mt-6">
            <SendAgainForm kind="verify" enabled={emailOn} askForEmail />
          </div>
        </>
      )}

      <div className="mt-10 border-t border-line pt-6 text-sm text-ink-2">
        Already confirmed?{" "}
        <Link href="/login" className="font-medium text-accent-text underline-offset-2 hover:underline">
          Sign in
        </Link>
      </div>
    </div>
  );
}
