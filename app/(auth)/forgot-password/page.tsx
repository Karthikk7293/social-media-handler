import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { EMAIL_TOKEN_TTL_MS } from "@/server/auth/email-tokens";
import { getViewer } from "@/server/auth/viewer";
import { flags } from "@/server/env";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false, follow: false } };

/**
 * Asks for a reset link. Off, with the reason under the button, until the
 * site's email keys are set. A Google account can use it too: the link then
 * adds a password.
 */
export default async function ForgotPasswordPage() {
  // Rendered per request: the email flag and the signed-in check read this deployment's settings and cookies.
  await connection();
  const live = flags.live();
  const emailOn = flags.email();
  if (live && (await getViewer())?.kind === "user") redirect("/settings#password");
  const minutes = Math.round(EMAIL_TOKEN_TTL_MS["reset-password"] / 60_000);

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Forgot your password?</h1>
      <p className="mt-2 mb-6 text-ink-2">
        Enter the email address you sign in with. If it has an account, we&apos;ll send a link to choose a new password. The link works
        for {minutes} minutes.
      </p>
      <ForgotPasswordForm
        enabled={emailOn}
        offReason={
          live
            ? "Password emails turn on once this site's email keys are added. Until then, sign in with Google, or contact support."
            : "Sign-in turns on once this site's sign-in keys are added."
        }
      />
      <div className="mt-10 border-t border-line pt-6 text-sm text-ink-2">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-accent-text underline-offset-2 hover:underline">
          Sign in
        </Link>
      </div>
    </div>
  );
}
