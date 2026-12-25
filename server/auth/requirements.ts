/**
 * Whether the app is live: Google sign-in, MongoDB and the token encryption
 * key are all configured. Pure (no Next.js imports) because proxy.ts and
 * server/env.ts must reach the same answer: if they disagreed, a visitor
 * would bounce between /login and the app forever.
 */
import { parseKey } from "../security/crypto.ts";

type Env = Record<string, string | undefined>;

/** AUTH_SECRET signs sessions. `openssl rand -base64 32` gives 44 characters. */
export const MIN_AUTH_SECRET_LENGTH = 32;

export function envValue(env: Env, name: string): string | undefined {
  const value = env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

/** A comma-separated list of emails, lower-cased. */
export function emailList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function validEncryptionKey(value: string | undefined): boolean {
  if (!value) return false;
  try {
    parseKey(value);
    return true;
  } catch {
    return false;
  }
}

export function strongAuthSecret(value: string | undefined): boolean {
  return Boolean(value && value.length >= MIN_AUTH_SECRET_LENGTH);
}

/**
 * EMAIL_FROM as Resend accepts it: `name@example.com` or
 * `Display Name <name@example.com>`. One address, no line breaks. Resend
 * also needs the domain verified; only Resend can say whether it is.
 */
export function validEmailFrom(value: string | undefined): boolean {
  if (!value || value.length > 320 || /[\r\n]/.test(value)) return false;
  const address = /^[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+$/;
  const named = /^([^<>"]*|"[^"]*")\s*<([^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)>$/.exec(value);
  return address.test(value) || Boolean(named && named[1].trim() !== "");
}

/**
 * Live = people sign in with Google and each gets a private workspace saved
 * in MongoDB. Anything less and the whole app is the open demo.
 */
export function isLiveConfigured(env: Env): boolean {
  return Boolean(
    strongAuthSecret(envValue(env, "AUTH_SECRET")) &&
      envValue(env, "GOOGLE_CLIENT_ID") &&
      envValue(env, "GOOGLE_CLIENT_SECRET") &&
      emailList(envValue(env, "ADMIN_EMAILS")).length > 0 &&
      envValue(env, "MONGODB_URI") &&
      validEncryptionKey(envValue(env, "TOKEN_ENCRYPTION_KEY")),
  );
}
