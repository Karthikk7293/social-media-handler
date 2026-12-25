"use client";

import { useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import { changePasswordAction, sendSetPasswordLinkAction } from "@/app/actions/profile";
import { AuthField, fieldAria } from "@/components/auth/auth-field";
import { OffNote } from "@/components/auth/off-note";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import type { AuthFormState } from "@/lib/auth-forms";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-policy";

const HINT = `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters. A few unrelated words make a good one.`;

function Status({ state }: { state: AuthFormState<string> }) {
  return (
    <p role="status" className={state && !state.ok ? "text-sm text-bad" : "text-sm text-ink-2"}>
      {state?.message ?? null}
    </p>
  );
}

/** Change the password: the current one, then the new one. Signs out every other device. */
export function ChangePasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(changePasswordAction, null as AuthFormState<"currentPassword" | "newPassword">);
  const errors = state?.fieldErrors ?? {};

  return (
    <form action={action} className="flex max-w-sm flex-col gap-4" noValidate>
      {/* For password managers: which account this password belongs to. */}
      <input type="text" name="username" value={email} autoComplete="username" readOnly hidden />
      <AuthField id="current-password" label="Current password" error={errors.currentPassword}>
        <PasswordInput
          id="current-password"
          name="currentPassword"
          autoComplete="current-password"
          required
          {...fieldAria("current-password", errors.currentPassword)}
        />
      </AuthField>
      <AuthField id="new-password" label="New password" error={errors.newPassword} hint={HINT}>
        <PasswordInput
          id="new-password"
          name="newPassword"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          {...fieldAria("new-password", errors.newPassword, HINT)}
        />
      </AuthField>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
          {pending ? "Changing…" : "Change password"}
        </Button>
        <Status state={state} />
      </div>
    </form>
  );
}

/**
 * Set a password on a Google-only account: we email a link to choose one,
 * so only someone who can read that inbox can add a password. Off, with the
 * reason, until the site's email keys are set.
 */
export function SetPasswordButton({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState(sendSetPasswordLinkAction, null as AuthFormState);

  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          variant="secondary"
          disabled={!enabled || pending || Boolean(state?.ok)}
          aria-describedby={enabled ? undefined : "set-password-off"}
        >
          {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
          {pending ? "Sending…" : "Email me a link to set a password"}
        </Button>
        <Status state={state} />
      </div>
      {enabled ? null : <OffNote id="set-password-off">Password emails turn on once this site&apos;s email keys are added.</OffNote>}
    </form>
  );
}
