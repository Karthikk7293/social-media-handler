"use client";

import { useActionState } from "react";
import { requestPasswordResetAction } from "@/app/actions/password-auth";
import { Input } from "@/components/ui/field";
import { parseEmailField, type AuthFormState } from "@/lib/auth-forms";
import { AuthField, fieldAria } from "./auth-field";
import { FormMessage } from "./form-message";
import { OffNote } from "./off-note";
import { rememberPendingEmail } from "./pending-email";
import { SubmitButton } from "./submit-button";

/** Asks for a reset link. The answer is the same whether or not the address has an account. */
export function ForgotPasswordForm({ enabled, offReason }: { enabled: boolean; offReason: string }) {
  const [state, action] = useActionState(requestPasswordResetAction, null as AuthFormState<"email">);
  const error = state?.fieldErrors?.email;

  return (
    <form
      action={action}
      onSubmit={(event) => {
        const parsed = parseEmailField(new FormData(event.currentTarget).get("email"));
        if (parsed.ok) rememberPendingEmail(parsed.email);
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      {state && !state.ok && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <AuthField id="forgot-email" label="Email" error={error}>
        <Input
          id="forgot-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={state?.values?.email ?? ""}
          disabled={!enabled}
          className="h-11"
          {...fieldAria("forgot-email", error)}
        />
      </AuthField>
      <SubmitButton pendingLabel="Sending…" disabled={!enabled} describedBy={enabled ? undefined : "forgot-off"}>
        Send me a reset link
      </SubmitButton>
      {enabled ? null : <OffNote id="forgot-off">{offReason}</OffNote>}
    </form>
  );
}
