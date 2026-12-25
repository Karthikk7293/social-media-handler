/**
 * The sign-in, sign-up, password and profile forms: reading their FormData
 * and the state their server actions answer with. Pure and browser-safe, so
 * the forms (client) and the actions (server) read fields the same way.
 * Validation itself lives in lib/profile.ts and lib/password-policy.ts.
 */
import { EMAIL_MAX, isEmailAddress, type ProfileField, type ProfileInput, type SignUpInput } from "./profile.ts";
import { normalizeEmail } from "./text.ts";

/**
 * What a form action answers (null before the first submit). Successful
 * sign-in, sign-up and reset actions redirect instead of answering.
 */
export type AuthFormState<F extends string = string> = null | {
  ok: boolean;
  /** A message for the whole form, shown as an alert (ok: false) or a status line (ok: true). */
  message?: string;
  fieldErrors?: Partial<Record<F, string>>;
  /** What was typed, to refill the fields. Never a password. */
  values?: Partial<Record<F, string>>;
  /** Password sign-in: right password, unconfirmed email. The form offers to send the link again. */
  unverified?: boolean;
  /** An emailed link that's unknown, used or expired. The page offers a new one. */
  linkExpired?: boolean;
  /** "Send again": when the button may be used again (ms since the epoch). */
  retryAt?: number;
};

/** A field's text, or "" for a missing field or a file. */
export function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export const PROFILE_FORM_FIELDS = ["name", "dateOfBirth", "country", "region", "designation", "designationOther"] as const satisfies readonly ProfileField[];

/** Fields that are never echoed back to the browser or kept in form state. */
const SECRET_FIELDS: ReadonlySet<string> = new Set(["password", "currentPassword", "newPassword", "token"]);

/** The profile fields as typed (validateProfile() trims and checks them). */
export function profileInputFrom(formData: FormData): ProfileInput {
  return Object.fromEntries(PROFILE_FORM_FIELDS.map((field) => [field, formText(formData, field)]));
}

/** The sign-up fields as typed (validateSignUp() checks them). */
export function signUpInputFrom(formData: FormData): SignUpInput {
  return { ...profileInputFrom(formData), email: formText(formData, "email"), password: formText(formData, "password") };
}

/** The typed values of these fields, to refill the form after an error. Passwords and tokens are always left out. */
export function echoValues<F extends string>(formData: FormData, fields: readonly F[]): Partial<Record<F, string>> {
  const values: Partial<Record<F, string>> = {};
  for (const field of fields) {
    if (SECRET_FIELDS.has(field)) continue;
    const value = formText(formData, field);
    if (value !== "") values[field] = value.slice(0, 500);
  }
  return values;
}

/**
 * The longest password sign-in will hash. Longer than the sign-up limit on
 * purpose: if that limit is ever lowered, older passwords must still work.
 * Anything longer can't be anyone's password, so it's refused without
 * hashing (no expensive work for junk).
 */
export const SIGN_IN_PASSWORD_MAX = 1024;

export interface SignInInput {
  /** Trimmed and lower-cased. */
  email: string;
  /** As typed: never trimmed. */
  password: string;
  next: string | null;
}

export function signInInputFrom(formData: FormData): SignInInput {
  const next = formText(formData, "next");
  return { email: normalizeEmail(formText(formData, "email")), password: formText(formData, "password"), next: next || null };
}

export type EmailFieldResult = { ok: true; email: string } | { ok: false; error: string };

/** One email address field (forgot password, send again). */
export function parseEmailField(value: unknown): EmailFieldResult {
  const email = normalizeEmail(typeof value === "string" ? value : "");
  if (email === "") return { ok: false, error: "Enter your email address." };
  if (email.length > EMAIL_MAX || !isEmailAddress(email)) return { ok: false, error: "Enter an email address like name@example.com." };
  return { ok: true, email };
}

/** What /check-email is about. Anything else reads as a sign-up. */
export type CheckEmailReason = "signup" | "reset";

export function checkEmailReason(value: unknown): CheckEmailReason {
  return value === "reset" ? "reset" : "signup";
}
