"use client";

import { useActionState, useSyncExternalStore } from "react";
import { sendLinkAgainAction } from "@/app/actions/password-auth";
import { Input } from "@/components/ui/field";
import type { AuthFormState } from "@/lib/auth-forms";
import { AuthField, fieldAria } from "./auth-field";
import { FormMessage } from "./form-message";
import { OffNote } from "./off-note";
import { usePendingEmail } from "./pending-email";
import { SubmitButton } from "./submit-button";

function subscribeSecond(onChange: () => void) {
  const id = window.setInterval(onChange, 1000);
  return () => window.clearInterval(id);
}

/** The time, to the second (0 during the server render). */
function useSecond(): number {
  return useSyncExternalStore(
    subscribeSecond,
    () => Math.floor(Date.now() / 1000),
    () => 0,
  );
}

/**
 * "Send again" for a confirmation link (`verify`) or a reset link
 * (`reset`). Uses the address remembered in this tab when there is one,
 * otherwise asks for it. After a send the button rests for a short while;
 * the server also limits how many emails one address and one network get.
 */
export function SendAgainForm({ kind, enabled, askForEmail = false }: { kind: "verify" | "reset"; enabled: boolean; askForEmail?: boolean }) {
  const [state, action] = useActionState(sendLinkAgainAction, null as AuthFormState<"email">);
  const remembered = usePendingEmail();
  const now = useSecond();
  const email = askForEmail ? null : remembered;
  const waitSeconds = state?.retryAt ? Math.max(0, Math.ceil(state.retryAt / 1000 - now)) : 0;
  const resting = now > 0 && waitSeconds > 0;
  const error = state?.fieldErrors?.email;
  const label = kind === "reset" ? "Send the reset link again" : "Send the confirmation link again";

  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <input type="hidden" name="kind" value={kind} />
      {email ? (
        <input type="hidden" name="email" value={email} />
      ) : (
        <AuthField id="again-email" label="Email" error={error}>
          <Input
            id="again-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            defaultValue={state?.values?.email ?? ""}
            disabled={!enabled}
            className="h-11"
            {...fieldAria("again-email", error)}
          />
        </AuthField>
      )}
      <SubmitButton variant="secondary" pendingLabel="Sending…" disabled={!enabled || resting} describedBy={enabled ? undefined : "again-off"}>
        {resting ? `${label} (${waitSeconds}s)` : label}
      </SubmitButton>
      {enabled ? null : <OffNote id="again-off">Emails turn on once this site&apos;s email keys are added.</OffNote>}
      {state?.message ? <FormMessage tone={state.ok ? "success" : "error"}>{state.message}</FormMessage> : null}
    </form>
  );
}
