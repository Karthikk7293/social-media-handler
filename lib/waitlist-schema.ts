/**
 * The early-access form: field rules, normalization, the honeypot and the
 * rate-limit numbers. Pure (zod and relative .ts imports only, no server-only
 * or next/* imports), so node:test can load it and the form and the server
 * agree on every limit.
 *
 * Client components may only `import type` from here: the zod schema below is
 * built at load time and would otherwise end up in the browser bundle.
 */
import { z } from "zod";
import { PLANS, type PlanId } from "./pricing.ts";

/** How many social accounts someone manages. `value` is what's stored. */
export const ACCOUNT_RANGES = [
  { value: "1-3", label: "1–3" },
  { value: "4-15", label: "4–15" },
  { value: "16-50", label: "16–50" },
  { value: "50+", label: "More than 50" },
] as const;

export type AccountRange = (typeof ACCOUNT_RANGES)[number]["value"];

export const DEFAULT_PLAN: PlanId = "pro";

export const SIGNUP_LIMITS = { name: 100, email: 254, company: 120 } as const;

/** Hidden field that people never see. Bots that fill in every input fill this one too. */
export const HONEYPOT_FIELD = "website";

/** About five sign-ups per hashed IP address per hour. */
export const RATE_LIMIT = { max: 5, windowMs: 60 * 60 * 1000 } as const;

export type SignupField = "name" | "email" | "company" | "accounts" | "plan" | "agree";
export type SignupFieldErrors = Partial<Record<SignupField, string>>;

/** The form as submitted: every field as a string ("" when missing). */
export interface SignupRaw {
  name: string;
  email: string;
  company: string;
  accounts: string;
  plan: string;
  agree: string;
  website: string;
}

/** What's echoed back after a failed submit so the form keeps what was typed. */
export interface SignupValues {
  name: string;
  email: string;
  company: string;
  accounts: string;
  plan: string;
  agree: boolean;
}

/** A valid, normalized sign-up. */
export interface SignupInput {
  name: string;
  email: string;
  company: string | null;
  accounts: AccountRange;
  plan: PlanId;
}

/** The server action's answer, used as `useActionState` state (null before the first submit). */
export type SignupState =
  | null
  | { ok: true; demo: boolean; email: string }
  | { ok: false; error: string | null; fieldErrors: SignupFieldErrors; values: SignupValues };

/* ------------------------------------------------------------ normalization */

// C0 control characters and DEL (whitespace among them is collapsed separately).
const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

/** Trims, drops control characters and collapses runs of whitespace into one space. */
export function normalizeText(value: string): string {
  return value.replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim();
}

/** Trimmed and lower-cased, so the same address is always one entry. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

const AGREED = new Set(["on", "yes", "true"]);

/* ------------------------------------------------------------------ schema */

const accountValues = ACCOUNT_RANGES.map((r) => r.value) as [AccountRange, ...AccountRange[]];
const planIds = PLANS.map((p) => p.id) as [PlanId, ...PlanId[]];

const signupSchema = z.object({
  name: z
    .string()
    .transform(normalizeText)
    .pipe(
      z
        .string()
        .min(1, { error: "Enter your name." })
        .max(SIGNUP_LIMITS.name, { error: `Keep your name under ${SIGNUP_LIMITS.name} characters.` }),
    ),
  email: z
    .string()
    .transform(normalizeEmail)
    .pipe(
      z
        .string()
        .min(1, { error: "Enter your work email." })
        .max(SIGNUP_LIMITS.email, { error: "That email address is too long." })
        .pipe(z.email({ error: "Enter a valid email address, like you@company.com." })),
    ),
  company: z
    .string()
    .transform(normalizeText)
    .pipe(z.string().max(SIGNUP_LIMITS.company, { error: `Keep the company name under ${SIGNUP_LIMITS.company} characters.` }))
    .transform((v) => (v === "" ? null : v)),
  accounts: z.enum(accountValues, { error: "Choose how many accounts you manage." }),
  plan: z
    .string()
    .transform((v) => v.trim() || DEFAULT_PLAN)
    .pipe(z.enum(planIds, { error: "Choose a plan." })),
  agree: z
    .string()
    .transform((v) => AGREED.has(v.trim().toLowerCase()))
    .pipe(z.literal(true, { error: "Please agree to the Terms of service and Privacy policy to join." })),
});

/* ---------------------------------------------------------------- helpers */

interface FormLike {
  get(name: string): unknown;
}

/** Reads the form's fields as plain strings. Files and missing fields become "". */
export function readSignupForm(form: FormLike): SignupRaw {
  const read = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    name: read("name"),
    email: read("email"),
    company: read("company"),
    accounts: read("accounts"),
    plan: read("plan"),
    agree: read("agree"),
    website: read(HONEYPOT_FIELD),
  };
}

/** True when the hidden field has anything in it: answer as if it worked, and store nothing. */
export function isHoneypotHit(raw: SignupRaw): boolean {
  return raw.website.trim() !== "";
}

/** What was typed, capped so a huge submission isn't echoed back in full. */
export function echoValues(raw: SignupRaw): SignupValues {
  const cap = (value: string, max: number) => value.slice(0, max + 50);
  return {
    name: cap(raw.name, SIGNUP_LIMITS.name),
    email: cap(raw.email, SIGNUP_LIMITS.email),
    company: cap(raw.company, SIGNUP_LIMITS.company),
    accounts: cap(raw.accounts, 10),
    plan: cap(raw.plan, 20),
    agree: AGREED.has(raw.agree.trim().toLowerCase()),
  };
}

export type SignupValidation =
  | { ok: true; data: SignupInput }
  | { ok: false; fieldErrors: SignupFieldErrors; values: SignupValues };

/** Validates and normalizes a submission. The first problem per field wins. */
export function validateSignup(raw: SignupRaw): SignupValidation {
  const result = signupSchema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data };

  const fieldErrors: SignupFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as SignupField | undefined;
    if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
  }
  return { ok: false, fieldErrors, values: echoValues(raw) };
}

interface HeadersLike {
  get(name: string): string | null;
}

/**
 * The visitor's IP address, for rate limiting only (it's hashed before it's
 * stored). x-real-ip first, then the first x-forwarded-for entry; Vercel sets
 * both and overwrites any value the client sent.
 */
export function clientIpFrom(headers: HeadersLike): string | null {
  const real = headers.get("x-real-ip")?.trim();
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = real || forwarded || "";
  return ip !== "" && ip.length <= 64 ? ip : null;
}

/** The oldest attempt that still counts towards the limit. */
export function rateLimitWindowStart(now: Date): Date {
  return new Date(now.getTime() - RATE_LIMIT.windowMs);
}

/** True when this many recent attempts means the next one should be refused. */
export function isRateLimited(recentAttempts: number): boolean {
  return recentAttempts >= RATE_LIMIT.max;
}
