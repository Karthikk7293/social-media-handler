/**
 * Single-use tokens for the links in "confirm your email" and "reset your
 * password" emails.
 *
 * The person gets 32 random bytes (base64url, 43 characters) in the link;
 * MongoDB only ever stores the SHA-256 of it (server/repositories/auth-tokens.ts),
 * so a database leak can't be turned into working links. A token is used up
 * the moment it's checked (find-and-delete), and expires on its own.
 *
 * Pure (node:crypto only) so node:test can load it.
 */
import { createHash, randomBytes } from "node:crypto";

export type EmailTokenPurpose = "verify-email" | "reset-password";

const HOUR_MS = 3_600_000;

/** How long each kind of link works. */
export const EMAIL_TOKEN_TTL_MS: Readonly<Record<EmailTokenPurpose, number>> = Object.freeze({
  "verify-email": 24 * HOUR_MS,
  "reset-password": HOUR_MS,
});

const TOKEN_BYTES = 32;
/** 32 bytes in base64url, no padding. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface IssuedEmailToken {
  /** Goes into the emailed link. Never stored, never logged. */
  token: string;
  /** What MongoDB stores and looks up. */
  tokenHash: string;
  purpose: EmailTokenPurpose;
  createdAt: Date;
  expiresAt: Date;
}

export function hashEmailToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("base64url");
}

export function createEmailToken(purpose: EmailTokenPurpose, now: Date = new Date()): IssuedEmailToken {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  return {
    token,
    tokenHash: hashEmailToken(token),
    purpose,
    createdAt: new Date(now.getTime()),
    expiresAt: new Date(now.getTime() + EMAIL_TOKEN_TTL_MS[purpose]),
  };
}

/** The token from a link or form field if it's shaped like one, else null (don't hash or look up junk). */
export function parseEmailToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim();
  return TOKEN_PATTERN.test(token) ? token : null;
}

/** A token stops working at its expiry time exactly. */
export function isEmailTokenExpired(expiresAt: Date, now: Date = new Date()): boolean {
  return now.getTime() >= expiresAt.getTime();
}
