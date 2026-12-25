"use client";

import { useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import { updateProfileAction } from "@/app/actions/profile";
import { AuthField, fieldAria } from "@/components/auth/auth-field";
import { ProfileFields, type CountryLists } from "@/components/auth/profile-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import type { AuthFormState } from "@/lib/auth-forms";
import { NAME_MAX, type ProfileDetailsField } from "@/lib/profile";

/**
 * Settings → Profile: name, country, state or region, and designation. The
 * email (the username) is shown but can't be changed here.
 */
export function ProfileForm({
  email,
  lists,
  initial,
}: {
  email: string;
  lists: CountryLists;
  initial: Partial<Record<ProfileDetailsField, string>>;
}) {
  const [state, action, pending] = useActionState(updateProfileAction, null as AuthFormState<ProfileDetailsField>);
  const errors = state?.fieldErrors ?? {};
  const values = state?.values ?? initial;

  return (
    <form action={action} className="flex max-w-xl flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <AuthField id="profile-name" label="Name" error={errors.name}>
          <Input
            id="profile-name"
            name="name"
            autoComplete="name"
            maxLength={NAME_MAX}
            required
            defaultValue={values.name ?? ""}
            className="h-11"
            {...fieldAria("profile-name", errors.name)}
          />
        </AuthField>
        <AuthField id="profile-email" label="Email" hint="Your username. It can't be changed.">
          <Input
            id="profile-email"
            value={email}
            readOnly
            autoComplete="username"
            className="h-11 bg-surface-2 text-ink-2"
            {...fieldAria("profile-email", undefined, "Your username. It can't be changed.")}
          />
        </AuthField>
      </div>

      <ProfileFields lists={lists} values={values} errors={errors} />

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
          {pending ? "Saving…" : "Save profile"}
        </Button>
        <p role="status" className={state && !state.ok ? "text-sm text-bad" : "text-sm text-ink-2"}>
          {state?.message ?? (state && !state.ok ? "Check the fields above." : null)}
        </p>
      </div>
    </form>
  );
}
