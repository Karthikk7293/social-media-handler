"use client";

import Link from "next/link";
import { useActionState } from "react";
import { sendLinkAgainAction, signInWithPasswordAction } from "@/app/actions/password-auth";
import { Input } from "@/components/ui/field";
import type { AuthFormState } from "@/lib/auth-forms";
import { AuthField, fieldAria } from "./auth-field";
import { FormMessage } from "./form-message";
import { OffNote } from "./off-note";
import { PasswordInput } from "./password-input";
import { SubmitButton } from "./submit-button";

type Field = "email" | "password";

/**
 * Sign in with email and password. Off (with the reason under it) until
 * this site's sign-in keys are set. When the password is right but the
 * email isn't confirmed yet, a second small form offers a new link.
 */
export function PasswordSignInForm({ next, enabled }: { next: string; enabled: boolean }) {
  const [state, action] = useActionState(signInWithPasswordAction, null as AuthFormState<Field>);
  const [resend, resendAction] = useActionState(sendLinkAgainAction, null as AuthFormState<"email">);
  const errors = state?.fieldErrors ?? {};
  const email = state?.values?.email ?? "";

  return (
    <div>
      <form action={action} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="next" value={next} />
        {state && !state.ok && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}

        <AuthField id="signin-email" label="Email" error={errors.email}>
          <Input
            id="signin-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            defaultValue={email}
            disabled={!enabled}
            className="h-11"
            {...fieldAria("signin-email", errors.email)}
          />
        </AuthField>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="signin-password" className="text-sm font-medium text-ink">
              Password
            </label>
            <Link href="/forgot-password" className="text-xs font-medium text-accent-text underline-offset-2 hover:underline">
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="signin-password"
            name="password"
            autoComplete="current-password"
            required
            disabled={!enabled}
            {...fieldAria("signin-password", errors.password)}
          />
          {errors.password ? (
            <p id="signin-password-error" className="text-xs text-bad">
              {errors.password}
            </p>
          ) : null}
        </div>

        <SubmitButton pendingLabel="Signing in…" disabled={!enabled} describedBy={enabled ? undefined : "password-signin-off"}>
          Sign in
        </SubmitButton>
        {enabled ? null : (
          <OffNote id="password-signin-off">Email sign-in turns on once this site&apos;s sign-in keys are added.</OffNote>
        )}
      </form>

      {state?.unverified && email ? (
        <form action={resendAction} className="mt-4 flex flex-col gap-2 rounded-lg border border-line bg-surface-2 p-3">
          <input type="hidden" name="kind" value="verify" />
          <input type="hidden" name="email" value={email} />
          <p className="text-sm text-ink-2">
            We&apos;ll send a new confirmation link to <span className="font-medium break-all text-ink">{email}</span>.
          </p>
          <SubmitButton variant="secondary" pendingLabel="Sending…" disabled={Boolean(resend?.ok)}>
            Send a new confirmation link
          </SubmitButton>
          {resend?.message ? <FormMessage tone={resend.ok ? "success" : "error"}>{resend.message}</FormMessage> : null}
        </form>
      ) : null}
    </div>
  );
}
