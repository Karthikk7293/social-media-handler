"use client";

import { useActionState, useState, type FormEvent } from "react";
import { completeProfileAction } from "@/app/actions/profile";
import { Input } from "@/components/ui/field";
import { profileInputFrom, type AuthFormState } from "@/lib/auth-forms";
import { DOB_MESSAGES, EARLIEST_BIRTH_YEAR, MIN_AGE, NAME_MAX, validateProfile, type ProfileField } from "@/lib/profile";
import { AuthField, fieldAria } from "./auth-field";
import { FormMessage } from "./form-message";
import { ProfileFields, type CountryLists } from "./profile-fields";
import { SubmitButton } from "./submit-button";

const FIELD_IDS: Record<ProfileField, string> = {
  name: "welcome-name",
  dateOfBirth: "welcome-dob",
  country: "country",
  region: "region",
  designation: "designation",
  designationOther: "designationOther",
};
const FIELD_ORDER = Object.keys(FIELD_IDS) as ProfileField[];
const DOB_HINT = `You need to be ${MIN_AGE} or older to use Social Media Handler. We only use it to check that.`;

/**
 * Finishing the profile after a Google sign-up: name, date of birth and the
 * optional details. Mistakes are shown here before sending; being under 18
 * is left to the server, which signs the person out (and deletes an empty
 * account) without storing the date.
 */
export function WelcomeForm({
  lists,
  maxDateOfBirth,
  next,
  initial,
}: {
  lists: CountryLists;
  maxDateOfBirth: string;
  next: string;
  initial: Partial<Record<ProfileField, string>>;
}) {
  const [state, action] = useActionState(completeProfileAction, null as AuthFormState<ProfileField>);
  const [clientErrors, setClientErrors] = useState<Partial<Record<ProfileField, string>> | null>(null);
  const errors = clientErrors ?? state?.fieldErrors ?? {};
  const values = state?.values ?? initial;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const checked = validateProfile(profileInputFrom(new FormData(event.currentTarget)));
    const problems = checked.ok ? {} : { ...checked.errors };
    if (problems.dateOfBirth === DOB_MESSAGES.underage) delete problems.dateOfBirth;
    const first = FIELD_ORDER.find((f) => problems[f]);
    if (first) {
      event.preventDefault();
      setClientErrors(problems);
      document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }
    setClientErrors(null);
  }

  return (
    <form action={action} onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state && !state.ok && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}

      <AuthField id="welcome-name" label="Name" error={errors.name}>
        <Input
          id="welcome-name"
          name="name"
          autoComplete="name"
          maxLength={NAME_MAX}
          required
          defaultValue={values.name ?? ""}
          className="h-11"
          {...fieldAria("welcome-name", errors.name)}
        />
      </AuthField>

      <AuthField id="welcome-dob" label="Date of birth" error={errors.dateOfBirth} hint={DOB_HINT}>
        <Input
          id="welcome-dob"
          name="dateOfBirth"
          type="date"
          autoComplete="bday"
          min={`${EARLIEST_BIRTH_YEAR}-01-01`}
          max={maxDateOfBirth}
          required
          defaultValue={values.dateOfBirth ?? ""}
          className="h-11"
          {...fieldAria("welcome-dob", errors.dateOfBirth, DOB_HINT)}
        />
      </AuthField>

      <ProfileFields lists={lists} values={values} errors={errors} />

      <SubmitButton pendingLabel="Saving…">Continue</SubmitButton>
    </form>
  );
}
