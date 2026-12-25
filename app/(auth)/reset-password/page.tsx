import type { Metadata } from "next";
import Link from "next/link";
import { FormMessage } from "@/components/auth/form-message";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { parseEmailToken } from "@/server/auth/email-tokens";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false } };

/**
 * Where the reset link lands. The token is only checked when the form is
 * sent, never on load, so a mail scanner opening the link can't use it up.
 * Saving signs out every other device and signs this one in.
 */
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const token = parseEmailToken(typeof params.token === "string" ? params.token : null);

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Choose a new password</h1>
      {token ? (
        <>
          <p className="mt-2 mb-6 text-ink-2">
            Saving it signs you in here and signs you out on every other device. We&apos;ll email you to say it changed.
          </p>
          <ResetPasswordForm token={token} />
        </>
      ) : (
        <FormMessage tone="error" className="mt-6">
          This link is incomplete. Open it straight from the email, or{" "}
          <Link href="/forgot-password" className="font-medium underline underline-offset-2">
            ask for a new one
          </Link>
          .
        </FormMessage>
      )}
      <div className="mt-10 border-t border-line pt-6 text-sm text-ink-2">
        <Link href="/login" className="font-medium text-accent-text underline-offset-2 hover:underline">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
