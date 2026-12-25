import "server-only";
import { randomUUID } from "node:crypto";
import type { UserRecord } from "../auth/access";
import type { AuthProvider } from "../auth/account-linking";
import { newPasswordUpdate, type UserUpdate } from "../auth/sign-in-rules";
import { defineCollection } from "../db/client";
import type { DesignationId, ProfileData } from "../../lib/profile";
import { deleteEmailTokensForUser } from "./auth-tokens";

/**
 * People with an account. Created on a first Google sign-in, or by the
 * email-and-password sign-up form (unconfirmed until they use the emailed
 * link). Each gets a private workspace: its id is chosen here, and the
 * workspace record itself is created at their first sign-in
 * (server/auth/sign-in.ts), so an address nobody confirms never gets one.
 *
 * Only server/auth and the auth actions read these; pages get a Viewer
 * (server/auth/viewer.ts) or a profile DTO (server/services/profile.ts),
 * never the record.
 */
export interface UserDoc extends UserRecord {
  createdAt: Date;
  /** Missing for a password sign-up that hasn't signed in yet. */
  lastSignInAt?: Date | null;
  /** scrypt hash (server/auth/password.ts). Never the password. Missing for Google-only accounts. */
  passwordHash?: string | null;
  /** When the address was proved: the emailed link, a password reset, or Google. */
  emailVerifiedAt?: Date | null;
  /** How this person can sign in. Missing on records from before passwords: those are Google accounts. */
  providers?: AuthProvider[];
  /** ISO 3166-1 alpha-2, e.g. "IN". */
  country?: string | null;
  region?: string | null;
  designation?: DesignationId | null;
  /** What they typed for designation "other". */
  designationOther?: string | null;
}

const users = defineCollection<UserDoc>("users", [
  { key: { email: 1 }, name: "email_unique", unique: true },
  { key: { workspaceId: 1 }, name: "workspace" },
]);

export interface GoogleProfile {
  email: string;
  name: string | null;
  picture: string | null;
}

function isDuplicateKey(err: unknown): boolean {
  return (err as { code?: number }).code === 11000;
}

export async function findUserById(userId: string): Promise<UserDoc | null> {
  return (await users()).findOne({ _id: userId });
}

/** By sign-in email: trimmed and lower-cased before it's stored and before it's looked up. */
export async function findUserByEmail(email: string): Promise<UserDoc | null> {
  return (await users()).findOne({ email: email.trim().toLowerCase() });
}

/**
 * A first Google sign-in: a confirmed account with Google linked. Null when
 * a parallel sign-in created the same email first (the caller looks again).
 */
export async function createGoogleUser(profile: GoogleProfile): Promise<UserDoc | null> {
  const now = new Date();
  const doc: UserDoc = {
    _id: randomUUID(),
    email: profile.email.trim().toLowerCase(),
    name: profile.name,
    picture: profile.picture,
    workspaceId: randomUUID(),
    status: "active",
    sessionVersion: 1,
    providers: ["google"],
    emailVerifiedAt: now,
    createdAt: now,
    lastSignInAt: now,
  };
  try {
    await (await users()).insertOne(doc);
    return doc;
  } catch (err) {
    if (isDuplicateKey(err)) return null;
    throw err;
  }
}

export interface NewPasswordUser extends ProfileData {
  email: string;
  /** hashPassword() output. */
  passwordHash: string;
}

/**
 * The sign-up form: an unconfirmed account that can't sign in until the
 * emailed link is used. Null when the email already has an account (a
 * parallel sign-up won the race); the form answers the same either way.
 */
export async function createPasswordUser(input: NewPasswordUser): Promise<UserDoc | null> {
  const doc: UserDoc = {
    _id: randomUUID(),
    email: input.email.trim().toLowerCase(),
    name: input.name,
    picture: null,
    workspaceId: randomUUID(),
    status: "active",
    sessionVersion: 1,
    providers: ["password"],
    passwordHash: input.passwordHash,
    emailVerifiedAt: null,
    dateOfBirth: input.dateOfBirth,
    country: input.country,
    region: input.region,
    designation: input.designation,
    designationOther: input.designationOther,
    createdAt: new Date(),
    lastSignInAt: null,
  };
  try {
    await (await users()).insertOne(doc);
    return doc;
  } catch (err) {
    if (isDuplicateKey(err)) return null;
    throw err;
  }
}

/** Applies an update built by server/auth/sign-in-rules.ts and returns the record as it is now. */
export async function applyUserUpdate(userId: string, update: UserUpdate): Promise<UserDoc | null> {
  if (!update.$set && !update.$unset && !update.$inc) return findUserById(userId);
  return (await users()).findOneAndUpdate({ _id: userId }, update, { returnDocument: "after" });
}

/**
 * A new password from a reset link, the Settings page, or a set-password
 * link: stores the hash, marks the email confirmed, signs out every other
 * session (session version) and cancels the outstanding emailed links.
 * Returns the updated record, whose sessionVersion the caller's new session
 * must carry.
 */
export async function setUserPassword(user: UserDoc, newHash: string): Promise<UserDoc> {
  const updated = await applyUserUpdate(user._id, newPasswordUpdate(user, newHash, new Date()));
  if (!updated) throw new Error("The user no longer exists");
  await deleteEmailTokensForUser(user._id);
  return updated;
}

/** After a successful sign-in, when needsRehash() says the stored parameters are out of date. No sign-out. */
export async function replacePasswordHash(userId: string, newHash: string): Promise<void> {
  await (await users()).updateOne({ _id: userId }, { $set: { passwordHash: newHash } });
}

/**
 * The emailed confirmation link was used, with the right password. Matches
 * on the hash that password was checked against, so if it was replaced or
 * dropped in the meantime (a reset, Google taking the account over) nothing
 * changes and the answer is null.
 */
export async function markEmailVerified(userId: string, checkedPasswordHash: string): Promise<UserDoc | null> {
  return (await users()).findOneAndUpdate(
    { _id: userId, status: "active", passwordHash: checkedPasswordHash },
    { $set: { emailVerifiedAt: new Date() } },
    { returnDocument: "after" },
  );
}

export async function touchLastSignIn(userId: string): Promise<void> {
  await (await users()).updateOne({ _id: userId }, { $set: { lastSignInAt: new Date() } });
}

export type ProfileUpdate = Partial<Pick<UserDoc, "name" | "dateOfBirth" | "country" | "region" | "designation" | "designationOther">>;

/** Name, date of birth (only from /welcome) and the optional details, already validated (lib/profile.ts). */
export async function updateUserProfile(userId: string, profile: ProfileUpdate): Promise<void> {
  const set = Object.fromEntries(Object.entries(profile).filter(([, value]) => value !== undefined));
  if (Object.keys(set).length === 0) return;
  await (await users()).updateOne({ _id: userId }, { $set: set });
}

/** Signs the user out on every device: their existing session cookies stop matching. */
export async function bumpSessionVersion(userId: string): Promise<void> {
  await (await users()).updateOne({ _id: userId }, { $inc: { sessionVersion: 1 } });
}

export async function deleteUser(userId: string): Promise<void> {
  await (await users()).deleteOne({ _id: userId });
}
