import "server-only";
import { defineCollection } from "../db/client";
import { isEmailTokenExpired, type EmailTokenPurpose, type IssuedEmailToken } from "../auth/email-tokens";

/**
 * Outstanding "confirm your email" and "reset your password" links. Only
 * the SHA-256 of each token is stored (as _id), never the token itself.
 * MongoDB deletes expired ones (TTL index on expiresAt); using a link
 * deletes it at once, so each works one time.
 *
 * Not workspace data: the token belongs to a user, before they may have a
 * session. Deleting an account should call deleteEmailTokensForUser().
 */
interface AuthTokenDoc {
  /** hashEmailToken(token). */
  _id: string;
  purpose: EmailTokenPurpose;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
}

const authTokens = defineCollection<AuthTokenDoc>("auth_tokens", [
  { key: { expiresAt: 1 }, name: "ttl", expireAfterSeconds: 0 },
  { key: { userId: 1, purpose: 1 }, name: "user_purpose" },
]);

/** Stores a freshly issued token (from createEmailToken) for this user. */
export async function saveEmailToken(
  userId: string,
  issued: Pick<IssuedEmailToken, "tokenHash" | "purpose" | "createdAt" | "expiresAt">,
): Promise<void> {
  await (await authTokens()).insertOne({
    _id: issued.tokenHash,
    purpose: issued.purpose,
    userId,
    createdAt: issued.createdAt,
    expiresAt: issued.expiresAt,
  });
}

/**
 * Looks a token up without using it: the reset form checks the new password
 * against the account (its email and name) first, so a rejected password
 * doesn't burn the link. Null when unknown, for another purpose, or expired.
 * Call consumeEmailToken() before acting on it.
 */
export async function findEmailToken(
  tokenHash: string,
  purpose: EmailTokenPurpose,
  now: Date = new Date(),
): Promise<{ userId: string } | null> {
  const doc = await (await authTokens()).findOne({ _id: tokenHash, purpose });
  if (!doc || isEmailTokenExpired(doc.expiresAt, now)) return null;
  return { userId: doc.userId };
}

/**
 * Uses a token: finds and deletes it in one step, so two clicks on the same
 * link can't both succeed. Returns its user, or null when the token is
 * unknown, already used, for another purpose, or expired (an expired one the
 * TTL monitor hasn't removed yet is deleted here too).
 */
export async function consumeEmailToken(
  tokenHash: string,
  purpose: EmailTokenPurpose,
  now: Date = new Date(),
): Promise<{ userId: string } | null> {
  const doc = await (await authTokens()).findOneAndDelete({ _id: tokenHash, purpose });
  if (!doc || isEmailTokenExpired(doc.expiresAt, now)) return null;
  return { userId: doc.userId };
}

/**
 * Cancels a user's outstanding links: after a password reset or change (the
 * other reset links), after Google takes over an unconfirmed account, and
 * when the account is deleted. Without a purpose, every kind.
 */
export async function deleteEmailTokensForUser(userId: string, purpose?: EmailTokenPurpose): Promise<number> {
  const filter = purpose ? { userId, purpose } : { userId };
  const result = await (await authTokens()).deleteMany(filter);
  return result.deletedCount;
}
