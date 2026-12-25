"use client";

import { useActionState, useState, type FormEvent } from "react";
import { signUpAction } from "@/app/actions/password-auth";
import { Input } from "@/components/ui/field";
import { signUpInputFrom, type AuthFormState } from "@/lib/auth-forms";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-policy";
import { EARLIEST_BIRTH_YEAR, EMAIL_MAX, MIN_AGE, NAME_MAX, validateSignUp, type SignUpField } from "@/lib/profile";
import { AuthField, fieldAria } from "./auth-field";
import { FormMessage } from "./form-message";
import { OffNote } from "./off-note";
import { rememberPendingEmail } from "./pending-email";
import { PasswordInput } from "./password-input";
import { ProfileFields, type CountryLists } from "./profile-fields";
import { SubmitButton } from "./submit-button";

const FIELD_ORDER: readonly SignUpField[] = ["name", "email", "password", "dateOfBirth", "country", "region", "designation", "designationOther"];
const FIELD_IDS: Record<SignUpField, string> = {
  name: "signup-name",
  email: "signup-email",
  password: "signup-password",
  dateOfBirth: "signup-dob",
  country: "country",
  region: "region",
  designation: "designation",
  designationOther: "designationOther",
};

const PASSWORD_HINT = `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters. A few unrelated words make a good one.`;
const DOB_HINT = `You need to be ${MIN_AGE} or older. We only use it to check that.`;

/**
 * The email-and-password sign-up form. The same rules run here (on submit,
 * so mistakes show without losing the password) and again on the server,
 * which also checks the password against known breaches. Off, with the
 * reason under the button, until the site's email keys are set.
 */
export function SignUpForm({
  lists,
  maxDateOfBirth,
  enabled,
  offReason,
}: {
  lists: CountryLists;
  /** YYYY-MM-DD: 18 years before today (UTC), from the server so both renders agree. */
  maxDateOfBirth: string;
  enabled: boolean;
  offReason: string;
}) {
  const [state, action] = useActionState(signUpAction, null as AuthFormState<SignUpField>);
  const [clientErrors, setClientErrors] = useState<Partial<Record<SignUpField, string>> | null>(null);
  const errors = clientErrors ?? state?.fieldErrors ?? {};
  const values = state?.values ?? {};

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const checked = validateSignUp(signUpInputFrom(data));
    if (!checked.ok) {
      event.preventDefault();
      setClientErrors(checked.errors);
      const first = FIELD_ORDER.find((f) => checked.errors[f]);
      if (first) document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }
    setClientErrors(null);
    rememberPendingEmail(checked.value.email);
  }

  return (
    <form action={action} onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {state && !state.ok && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}

      <AuthField id="signup-name" label="Name" error={errors.name}>
        <Input
          id="signup-name"
          name="name"
          autoComplete="name"
          maxLength={NAME_MAX}
          required
          defaultValue={values.name ?? ""}
          disabled={!enabled}
          className="h-11"
          {...fieldAria("signup-name", errors.name)}
        />
      </AuthField>

      <AuthField id="signup-email" label="Email" error={errors.email} hint="This is your username: you sign in with it.">
        <Input
          id="signup-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={EMAIL_MAX}
          required
          defaultValue={values.email ?? ""}
          disabled={!enabled}
          className="h-11"
          {...fieldAria("signup-email", errors.email, "This is your username: you sign in with it.")}
        />
      </AuthField>

      <AuthField id="signup-password" label="Password" error={errors.password} hint={PASSWORD_HINT}>
        <PasswordInput
          id="signup-password"
          name="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          disabled={!enabled}
          {...fieldAria("signup-password", errors.password, PASSWORD_HINT)}
        />
      </AuthField>

      <AuthField id="signup-dob" label="Date of birth" error={errors.dateOfBirth} hint={DOB_HINT}>
        <Input
          id="signup-dob"
          name="dateOfBirth"
          type="date"
          autoComplete="bday"
          min={`${EARLIEST_BIRTH_YEAR}-01-01`}
          max={maxDateOfBirth}
          required
          defaultValue={values.dateOfBirth ?? ""}
          disabled={!enabled}
          className="h-11"
          {...fieldAria("signup-dob", errors.dateOfBirth, DOB_HINT)}
        />
      </AuthField>

      <ProfileFields lists={lists} values={values} errors={errors} disabled={!enabled} />

      <SubmitButton pendingLabel="Creating your account…" disabled={!enabled} describedBy={enabled ? undefined : "signup-off"}>
        Create account
      </SubmitButton>
      {enabled ? null : <OffNote id="signup-off">{offReason}</OffNote>}
    </form>
  );
}
