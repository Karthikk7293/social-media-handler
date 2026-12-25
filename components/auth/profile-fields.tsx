"use client";

import { useState } from "react";
import { Input, Select } from "@/components/ui/field";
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

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <AuthField id="country" label="Country" optional error={errors.country}>
          <Select
            id="country"
            name="country"
            defaultValue={values.country ?? ""}
            onChange={(e) => setCountry(e.target.value)}
            autoComplete="country"
            disabled={disabled}
            className="h-11"
            {...fieldAria("country", errors.country)}
          >
            <option value="">Choose a country</option>
            <optgroup label="Suggested">
              {lists.featured.map((c) => (
                <option key={`featured-${c.code}`} value={c.code}>
                  {c.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="All countries">
              {lists.countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </optgroup>
          </Select>
        </AuthField>

        <AuthField id="region" label={label} optional error={errors.region}>
          {regions ? (
            <Select
              key={`list-${country}`}
              id="region"
              name="region"
              defaultValue={regionDefault}
              autoComplete="address-level1"
              disabled={disabled}
              className="h-11"
              {...fieldAria("region", errors.region)}
            >
              <option value="">Choose one</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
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
          onChange={(e) => setDesignation(e.target.value)}
          disabled={disabled}
          className="h-11"
          {...fieldAria("designation", errors.designation, "What describes your work best.")}
        >
          <option value="">Choose one</option>
          {DESIGNATIONS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </Select>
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
