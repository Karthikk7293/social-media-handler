"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPasswordAction } from "@/app/actions/password-auth";
import type { AuthFormState } from "@/lib/auth-forms";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-policy";
import { AuthField, fieldAria } from "./auth-field";
import { FormMessage } from "./form-message";
import { PasswordInput } from "./password-input";
import { SubmitButton } from "./submit-button";

const HINT = `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters. A few unrelated words make a good one.`;

/**
 * Chooses a new password from an emailed link. The token rides along in a
 * hidden field and is only checked when the form is sent, never when the
 * page opens (mail scanners open links).
 */
export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, null as AuthFormState<"password">);
  const error = state?.fieldErrors?.password;

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="token" value={token} />
      {state && !state.ok && state.message ? (
        <FormMessage tone="error">
          {state.message}
          {state.linkExpired ? (
            <>
              {" "}
              <Link href="/forgot-password" className="font-medium underline underline-offset-2">
                Get a new link
              </Link>
            </>
          ) : null}
        </FormMessage>
      ) : null}
      <AuthField id="reset-password" label="New password" error={error} hint={HINT}>
        <PasswordInput
          id="reset-password"
          name="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          {...fieldAria("reset-password", error, HINT)}
        />
      </AuthField>
      <SubmitButton pendingLabel="Saving…">Save my new password</SubmitButton>
    </form>
  );
}
