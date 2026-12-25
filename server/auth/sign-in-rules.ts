/**
 * The pure parts of the sign-in flows: where a fresh sign-in lands, and the
 * exact MongoDB update each account change makes. Callers (the Google
 * callback, the password actions, server/repositories/users.ts) load the
 * record, apply what these return and answer. No MongoDB or Next.js here, so
 * node:test covers every rule.
 */
import { DOB_MESSAGES, type FieldErrors } from "../../lib/profile.ts";
import { profileIncomplete, type UserRecord } from "./access.ts";
import { existingAccountFrom, type AccountChanges, type AuthProvider, type StoredAuthFields } from "./account-linking.ts";
import { safeReturnTo } from "./return-to.ts";

export const WELCOME_PATH = "/welcome";
const DEFAULT_PATH = "/dashboard";

/* ---------- Where to go ---------- */

/** A safe destination after finishing the profile: never /welcome itself (that would loop). */
export function afterWelcomePath(next: string | null | undefined): string {
  const target = safeReturnTo(next, DEFAULT_PATH);
  return target === WELCOME_PATH || target.startsWith(`${WELCOME_PATH}?`) || target.startsWith(`${WELCOME_PATH}/`)
    ? DEFAULT_PATH
    : target;
}

/** /welcome, carrying where to go once the profile is done (dropped when it's just the dashboard). */
export function welcomePath(next?: string | null): string {
  const target = afterWelcomePath(next);
  return target === DEFAULT_PATH ? WELCOME_PATH : `${WELCOME_PATH}?next=${encodeURIComponent(target)}`;
}

/** Where a fresh sign-in lands: /welcome first while there's no date of birth, else the page asked for. */
export function pathAfterSignIn(record: Pick<UserRecord, "dateOfBirth">, next: string | null | undefined): string {
  return profileIncomplete(record) ? welcomePath(next) : afterWelcomePath(next);
}

/** The only date-of-birth problem is being under 18 (the /welcome form then deletes an empty account). */
export function onlyUnderage(errors: FieldErrors<string>): boolean {
  return errors.dateOfBirth === DOB_MESSAGES.underage;
}

/* ---------- Updates to the user record ---------- */

/** What a sign-up form entered about the person. Cleared when Google takes over an unconfirmed account. */
export const PROFILE_FIELDS = ["dateOfBirth", "country", "region", "designation", "designationOther"] as const;

/** A MongoDB update. Empty parts are left out (an empty $set or $unset is an error on older servers). */
export interface UserUpdate {
  $set?: Record<string, unknown>;
  $unset?: Record<string, "">;
  $inc?: { sessionVersion: number };
}

/** The record fields these updates read. */
export type UpdatableRecord = StoredAuthFields & { name?: string | null };

const PROVIDER_ORDER: readonly AuthProvider[] = ["google", "password"];

function orderedProviders(providers: Iterable<AuthProvider>): AuthProvider[] {
  const set = new Set(providers);
  return PROVIDER_ORDER.filter((p) => set.has(p));
}

function finish(set: Record<string, unknown>, unset: Record<string, "">, bump: boolean): UserUpdate {
  const update: UserUpdate = {};
  if (Object.keys(set).length > 0) update.$set = set;
  if (Object.keys(unset).length > 0) update.$unset = unset;
  if (bump) update.$inc = { sessionVersion: 1 };
  return update;
}

export interface GoogleDetails {
  name: string | null;
  picture: string | null;
}

/**
 * The update for a Google sign-in that decideAccount() answered with
 * "sign-in". Always refreshes the picture and writes `providers` out in
 * full (older records have none: existingAccountFrom() reads them as Google
 * accounts). The name comes from Google only when the record has none, or
 * when an unconfirmed sign-up is taken over (its typed name is dropped with
 * the rest of the profile): names edited in Settings are kept.
 */
export function googleSignInUpdate(record: UpdatableRecord, changes: AccountChanges, google: GoogleDetails, now: Date): UserUpdate {
  const providers = new Set(existingAccountFrom(record).providers);
  if (changes.removeProvider) providers.delete(changes.removeProvider);
  if (changes.addProvider) providers.add(changes.addProvider);

  const set: Record<string, unknown> = { providers: orderedProviders(providers), picture: google.picture };
  const unset: Record<string, ""> = {};
  if (changes.markEmailVerified) set.emailVerifiedAt = now;
  if (changes.removePassword) unset.passwordHash = "";
  if (changes.resetProfile) {
    for (const field of PROFILE_FIELDS) unset[field] = "";
    set.name = google.name;
  } else if (!record.name?.trim() && google.name) {
    set.name = google.name;
  }
  return finish(set, unset, changes.bumpSessionVersion);
}

/**
 * The update for a new password (reset, change, or set from an emailed
 * link): store the hash, add "password" to the providers, mark the email
 * confirmed (using an emailed link proves it), and sign out every other
 * session. Finishing an unconfirmed sign-up this way also clears what that
 * sign-up typed (name, date of birth and the rest), because whoever typed it
 * never proved they own the address; the person fills it in on /welcome.
 */
export function newPasswordUpdate(record: UpdatableRecord, passwordHash: string, now: Date): UserUpdate {
  const existing = existingAccountFrom(record);
  const set: Record<string, unknown> = {
    passwordHash,
    providers: orderedProviders([...existing.providers, "password"]),
  };
  const unset: Record<string, ""> = {};
  if (!record.emailVerifiedAt) set.emailVerifiedAt = now;
  if (!existing.emailVerified) {
    for (const field of PROFILE_FIELDS) unset[field] = "";
    set.name = null;
  }
  return finish(set, unset, true);
}
