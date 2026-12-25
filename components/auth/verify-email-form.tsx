"use client";

import Link from "next/link";
import { useActionState } from "react";
import { verifyEmailAction } from "@/app/actions/password-auth";
import type { AuthFormState } from "@/lib/auth-forms";
import { AuthField, fieldAria } from "./auth-field";
import { FormMessage } from "./form-message";
import { PasswordInput } from "./password-input";
import { SendAgainForm } from "./send-again-form";
import { SubmitButton } from "./submit-button";

/**
 * "Confirm my email", with the password chosen at sign-up. The emailed token
 * is used only when this form is submitted (a POST), so a mail scanner
 * opening the link changes nothing, and only with the right password, so the
 * link can't activate a password somebody else chose for this address.
 */
export function VerifyEmailForm({ token, emailEnabled }: { token: string; emailEnabled: boolean }) {
  const [state, action] = useActionState(verifyEmailAction, null as AuthFormState<"password">);
  const passwordError = state?.fieldErrors?.password;

  if (state?.linkExpired) {
    return (
      <div className="flex flex-col gap-4">
        <FormMessage tone="error">{state.message}</FormMessage>
        <SendAgainForm kind="verify" enabled={emailEnabled} askForEmail />
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="token" value={token} />
      {state && !state.ok && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <AuthField id="verify-password" label="Your password" hint="The one you chose when you signed up." error={passwordError}>
        <PasswordInput
          id="verify-password"
          name="password"
          autoComplete="current-password"
          required
          {...fieldAria("verify-password", passwordError, true)}
        />
      </AuthField>
      <SubmitButton pendingLabel="Confirming…">Confirm my email</SubmitButton>
      <p className="text-sm text-ink-2">
        Forgot it, or didn&apos;t sign up yourself?{" "}
        <Link href="/forgot-password" className="font-medium text-accent-text underline-offset-2 hover:underline">
          Choose a new password
        </Link>
        . That confirms your email too.
      </p>
    </form>
  );
}
