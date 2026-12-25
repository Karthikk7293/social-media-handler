/**
 * What happens when someone signs in or signs up and the email may already
 * have an account. Pure (no MongoDB, no Next.js) so every rule is
 * unit-tested; the callers load the user, act on the decision and answer.
 *
 * The rules:
 * - Google proves the person owns the address (server/auth/google.ts only
 *   passes verified emails). Google sign-in to a confirmed password account
 *   links Google to it.
 * - Google sign-in to an unconfirmed password account takes it over: the
 *   password is dropped, the email marked confirmed, the profile reset and
 *   every session and emailed link cancelled. Otherwise someone could sign
 *   up with another person's address first, wait for them to arrive with
 *   Google, and keep a password into their account (pre-registration
 *   hijacking).
 * - Password sign-up for an address that already has an account creates and
 *   changes nothing. The owner gets a "you already have an account" email,
 *   and the page answers exactly as for a new sign-up ("check your email"),
 *   so sign-up never reveals who has an account.
 * - Confirming the email of a password sign-up needs the emailed link and the
 *   password chosen at sign-up. The link alone only proves who owns the
 *   address, not who chose the password: without the second check, someone
 *   could sign up with another person's address, wait for them to press
 *   "Confirm", and keep a working password into their account. The owner of
 *   the address who doesn't know that password uses "Forgot password?",
 *   which replaces it and clears what the sign-up typed.
 * - Password sign-in needs the right password and a confirmed email. A
 *   wrong password, no account, and a Google-only account all get the same
 *   answer, after the same amount of work (dummyVerifyPassword).
 */

export type AuthProvider = "google" | "password";

/** The user record fields these decisions read (see server/repositories/users.ts). */
export interface StoredAuthFields {
  _id: string;
  status: "active" | "disabled";
  passwordHash?: string | null;
  emailVerifiedAt?: Date | null;
  providers?: readonly AuthProvider[] | null;
}

export interface ExistingAccount {
  userId: string;
  status: "active" | "disabled";
  hasPassword: boolean;
  emailVerified: boolean;
  providers: readonly AuthProvider[];
}

/**
 * Reads a user record. Users created before passwords existed have no
 * `providers` and no `emailVerifiedAt`: they signed up with Google, so they
 * count as Google accounts with a confirmed email.
 */
export function existingAccountFrom(record: StoredAuthFields): ExistingAccount {
  const hasPassword = typeof record.passwordHash === "string" && record.passwordHash !== "";
  const providers: AuthProvider[] = record.providers?.length
    ? [...new Set(record.providers)]
    : hasPassword
      ? ["password"]
      : ["google"];
  const emailVerified = Boolean(record.emailVerifiedAt) || providers.includes("google");
  return { userId: record._id, status: record.status, hasPassword, emailVerified, providers };
}

export type AuthAttempt =
  /** Google sign-in or sign-up with a verified email. */
  | { kind: "google" }
  | { kind: "password-sign-up" }
  /** passwordMatches: verifyPassword() against the stored hash (or dummyVerifyPassword() when there's none). */
  | { kind: "password-sign-in"; passwordMatches: boolean }
  /** The emailed "confirm your email" link, with the password typed next to it. */
  | { kind: "confirm-email"; passwordMatches: boolean };

/** What to change on the existing user before starting the session. */
export interface AccountChanges {
  addProvider: AuthProvider | null;
  removeProvider: AuthProvider | null;
  /** Unset passwordHash. */
  removePassword: boolean;
  /** Set emailVerifiedAt to now. */
  markEmailVerified: boolean;
  /** Sign out every existing session. */
  bumpSessionVersion: boolean;
  /** deleteEmailTokensForUser(userId): outstanding confirm and reset links stop working. */
  revokeEmailTokens: boolean;
  /** Clear what the unconfirmed sign-up entered (date of birth, country, region, designation; name from Google). */
  resetProfile: boolean;
}

export const NO_CHANGES: Readonly<AccountChanges> = Object.freeze({
  addProvider: null,
  removeProvider: null,
  removePassword: false,
  markEmailVerified: false,
  bumpSessionVersion: false,
  revokeEmailTokens: false,
  resetProfile: false,
});

export type DenyReason =
  /** Wrong password, no account, or no password on the account: one answer for all three. */
  | "invalid-credentials"
  /** Right password, but the email isn't confirmed yet: offer to resend the link. */
  | "email-not-verified"
  /** The account is turned off. Only said after Google or the right password. */
  | "disabled";

export type AccountDecision =
  /** No account yet. Google: confirmed, sign in. Password: unconfirmed, send the confirmation email, no session. */
  | { action: "create"; provider: AuthProvider; emailVerified: boolean; sendVerificationEmail: boolean }
  | { action: "sign-in"; userId: string; changes: AccountChanges }
  /** Send existingAccountMessage(); answer as for a new sign-up. */
  | { action: "notify-existing"; userId: string; methods: { google: boolean; password: boolean; emailVerified: boolean } }
  /** Do nothing; answer as for a new sign-up. */
  | { action: "ignore"; userId: string }
  | { action: "deny"; reason: DenyReason; userId: string | null };

export function decideAccount(existing: ExistingAccount | null, attempt: AuthAttempt): AccountDecision {
  switch (attempt.kind) {
    case "google":
      return decideGoogle(existing);
    case "password-sign-up":
      return decidePasswordSignUp(existing);
    case "password-sign-in":
      return decidePasswordSignIn(existing, attempt.passwordMatches);
    case "confirm-email":
      return decideConfirmEmail(existing, attempt.passwordMatches);
  }
}

function decideGoogle(existing: ExistingAccount | null): AccountDecision {
  if (!existing) return { action: "create", provider: "google", emailVerified: true, sendVerificationEmail: false };
  if (existing.status !== "active") return { action: "deny", reason: "disabled", userId: existing.userId };

  if (existing.hasPassword && !existing.emailVerified) {
    // Pre-registration hijacking defence: whoever set that password never proved they own the address.
    return {
      action: "sign-in",
      userId: existing.userId,
      changes: {
        addProvider: "google",
        removeProvider: "password",
        removePassword: true,
        markEmailVerified: true,
        bumpSessionVersion: true,
        revokeEmailTokens: true,
        resetProfile: true,
      },
    };
  }

  const linked = existing.providers.includes("google");
  return {
    action: "sign-in",
    userId: existing.userId,
    changes: {
      ...NO_CHANGES,
      addProvider: linked ? null : "google",
      markEmailVerified: !existing.emailVerified,
    },
  };
}

function decidePasswordSignUp(existing: ExistingAccount | null): AccountDecision {
  if (!existing) return { action: "create", provider: "password", emailVerified: false, sendVerificationEmail: true };
  // A turned-off account gets no email: "sign in here" would only confuse.
  if (existing.status !== "active") return { action: "ignore", userId: existing.userId };
  return {
    action: "notify-existing",
    userId: existing.userId,
    methods: {
      google: existing.providers.includes("google"),
      password: existing.hasPassword,
      emailVerified: existing.emailVerified,
    },
  };
}

function decidePasswordSignIn(existing: ExistingAccount | null, passwordMatches: boolean): AccountDecision {
  if (!existing || !existing.hasPassword || !passwordMatches) {
    return { action: "deny", reason: "invalid-credentials", userId: existing?.userId ?? null };
  }
  if (existing.status !== "active") return { action: "deny", reason: "disabled", userId: existing.userId };
  if (!existing.emailVerified) return { action: "deny", reason: "email-not-verified", userId: existing.userId };
  return { action: "sign-in", userId: existing.userId, changes: { ...NO_CHANGES } };
}

function decideConfirmEmail(existing: ExistingAccount | null, passwordMatches: boolean): AccountDecision {
  if (!existing || !existing.hasPassword || !passwordMatches) {
    return { action: "deny", reason: "invalid-credentials", userId: existing?.userId ?? null };
  }
  if (existing.status !== "active") return { action: "deny", reason: "disabled", userId: existing.userId };
  return {
    action: "sign-in",
    userId: existing.userId,
    changes: { ...NO_CHANGES, markEmailVerified: !existing.emailVerified, revokeEmailTokens: true },
  };
}
