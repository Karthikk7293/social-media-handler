"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/field";
import { Select, type SelectOption } from "@/components/ui/select";
import {
  DESIGNATION_OTHER_MAX,
  DESIGNATIONS,
  REGION_MAX,
  regionLabel,
  regionsFor,
  type Country,
  type ProfileField,
} from "@/lib/profile";
import { AuthField, fieldAria } from "./auth-field";

const DESIGNATION_OPTIONS: readonly SelectOption[] = DESIGNATIONS.map((d) => ({ value: d.id, label: d.label }));

function countryOptions(countries: readonly Country[]): SelectOption[] {
  return countries.map((c) => ({ value: c.code, label: c.name }));
}

export interface CountryLists {
  /** Every country, sorted by English name. Built on the server and passed in, so server and browser render the same names. */
  countries: readonly Country[];
  /** Shown first (India, the United States). */
  featured: readonly Country[];
}

/**
 * The optional profile fields shared by sign-up, /welcome and Settings:
 * country (India and the US first), state or region (a list for India and
 * the US, free text elsewhere) and designation (the standard list, or
 * "Other" with a text box). All uncontrolled, refilled from `values` after
 * a failed submit; country and designation are also tracked here, because
 * they decide which region and "other" fields show.
 */
export function ProfileFields({
  lists,
  values,
  errors,
  disabled,
}: {
  lists: CountryLists;
  values: Partial<Record<ProfileField, string>>;
  errors: Partial<Record<ProfileField, string>>;
  disabled?: boolean;
}) {
  const [country, setCountry] = useState(values.country ?? "");
  const [designation, setDesignation] = useState(values.designation ?? "");
  const regions = regionsFor(country);
  const regionDefault = regions ? (regions.find((r) => r === values.region) ?? "") : (values.region ?? "");
  const label = regionLabel(country || null);
  const countryGroups = useMemo(
    () => [
      { label: "Suggested", options: countryOptions(lists.featured) },
      { label: "All countries", options: countryOptions(lists.countries) },
    ],
    [lists],
  );
  const regionOptions = useMemo(() => regions?.map((r) => ({ value: r, label: r })) ?? [], [regions]);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <AuthField id="country" label="Country" optional error={errors.country}>
          <Select
            id="country"
            name="country"
            defaultValue={values.country ?? ""}
            onValueChange={setCountry}
            options={countryGroups}
            placeholder="Choose a country"
            emptyLabel="None"
            autoComplete="country"
            disabled={disabled}
            className="h-11"
            {...fieldAria("country", errors.country)}
          />
        </AuthField>

        <AuthField id="region" label={label} optional error={errors.region}>
          {regions ? (
            <Select
              key={`list-${country}`}
              id="region"
              name="region"
              defaultValue={regionDefault}
              options={regionOptions}
              placeholder="Choose one"
              emptyLabel="None"
              autoComplete="address-level1"
              disabled={disabled}
              className="h-11"
              {...fieldAria("region", errors.region)}
            />
          ) : (
            <Input
              key="text"
              id="region"
              name="region"
              defaultValue={regionDefault}
              autoComplete="address-level1"
              maxLength={REGION_MAX}
              disabled={disabled}
              className="h-11"
              {...fieldAria("region", errors.region)}
            />
          )}
        </AuthField>
      </div>

      <AuthField id="designation" label="Designation" optional error={errors.designation} hint="What describes your work best.">
        <Select
          id="designation"
          name="designation"
          defaultValue={values.designation ?? ""}
          onValueChange={setDesignation}
          options={DESIGNATION_OPTIONS}
          placeholder="Choose one"
          emptyLabel="None"
          disabled={disabled}
          className="h-11"
          {...fieldAria("designation", errors.designation, "What describes your work best.")}
        />
      </AuthField>

      {designation === "other" ? (
        <AuthField id="designationOther" label="Your designation" error={errors.designationOther} hint="For example: Podcaster, Teacher, Chef.">
          <Input
            id="designationOther"
            name="designationOther"
            defaultValue={values.designationOther ?? ""}
            maxLength={DESIGNATION_OTHER_MAX}
            autoComplete="organization-title"
            required
            disabled={disabled}
            className="h-11"
            {...fieldAria("designationOther", errors.designationOther, "For example: Podcaster, Teacher, Chef.")}
          />
        </AuthField>
      ) : null}
    </>
  );
}
