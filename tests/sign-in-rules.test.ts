import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { decideAccount, existingAccountFrom, NO_CHANGES, type StoredAuthFields } from "../server/auth/account-linking.ts";
import {
  afterWelcomePath,
  googleSignInUpdate,
  newPasswordUpdate,
  onlyUnderage,
  pathAfterSignIn,
  PROFILE_FIELDS,
  welcomePath,
  type UpdatableRecord,
} from "../server/auth/sign-in-rules.ts";
import { DOB_MESSAGES } from "../lib/profile.ts";

const NOW = new Date("2026-12-26T10:00:00Z");
const GOOGLE = { name: "Asha from Google", picture: "https://example.com/a.png" };

function record(fields: Partial<UpdatableRecord> = {}): UpdatableRecord {
  return { _id: "u-1", status: "active", ...fields };
}

/** The changes decideAccount() asks for when this record signs in with Google. */
function googleChanges(rec: StoredAuthFields) {
  const decision = decideAccount(existingAccountFrom(rec), { kind: "google" });
  assert.equal(decision.action, "sign-in");
  return decision.action === "sign-in" ? decision.changes : NO_CHANGES;
}

describe("where a sign-in lands", () => {
  test("after /welcome: a safe page, never /welcome itself, the dashboard by default", () => {
    assert.equal(afterWelcomePath(null), "/dashboard");
    assert.equal(afterWelcomePath("/calendar?view=week"), "/calendar?view=week");
    assert.equal(afterWelcomePath("https://evil.example/steal"), "/dashboard");
    assert.equal(afterWelcomePath("//evil.example"), "/dashboard");
    assert.equal(afterWelcomePath("/welcome"), "/dashboard");
    assert.equal(afterWelcomePath("/welcome?next=/x"), "/dashboard");
  });

  test("/welcome carries the next page, but not the default one", () => {
    assert.equal(welcomePath(), "/welcome");
    assert.equal(welcomePath("/dashboard"), "/welcome");
    assert.equal(welcomePath("/posts/new"), "/welcome?next=%2Fposts%2Fnew");
    assert.equal(welcomePath("https://evil.example"), "/welcome");
  });

  test("no date of birth yet (a Google sign-up) goes to /welcome first", () => {
    assert.equal(pathAfterSignIn({}, "/calendar"), "/welcome?next=%2Fcalendar");
    assert.equal(pathAfterSignIn({ dateOfBirth: null }, null), "/welcome");
    assert.equal(pathAfterSignIn({ dateOfBirth: "1990-05-17" }, "/calendar"), "/calendar");
    assert.equal(pathAfterSignIn({ dateOfBirth: "1990-05-17" }, null), "/dashboard");
  });

  test("only an under-18 date of birth counts as underage", () => {
    assert.equal(onlyUnderage({ dateOfBirth: DOB_MESSAGES.underage }), true);
    assert.equal(onlyUnderage({ dateOfBirth: DOB_MESSAGES.invalid }), false);
    assert.equal(onlyUnderage({ name: "Enter your name." }), false);
  });
});

describe("Google sign-in updates", () => {
  test("an older Google user (no providers stored) gets them written out; the name is kept", () => {
    const rec = record({ name: "Asha (edited)" });
    const update = googleSignInUpdate(rec, googleChanges(rec), GOOGLE, NOW);
    assert.deepEqual(update, { $set: { providers: ["google"], picture: GOOGLE.picture } });
  });

  test("a record with no name takes Google's", () => {
    const rec = record({ name: "  " });
    const update = googleSignInUpdate(rec, googleChanges(rec), GOOGLE, NOW);
    assert.equal(update.$set?.name, GOOGLE.name);
  });

  test("linking Google to a confirmed password account keeps the password and profile", () => {
    const rec = record({ name: "Asha", passwordHash: "scrypt$hash", emailVerifiedAt: NOW, providers: ["password"] });
    const update = googleSignInUpdate(rec, googleChanges(rec), GOOGLE, NOW);
    assert.deepEqual(update.$set, { providers: ["google", "password"], picture: GOOGLE.picture });
    assert.equal(update.$unset, undefined);
    assert.equal(update.$inc, undefined);
  });

  test("taking over an unconfirmed password sign-up drops the password and what it typed, and signs everyone out", () => {
    const rec = record({ name: "Typed by someone", passwordHash: "scrypt$hash", emailVerifiedAt: null, providers: ["password"] });
    const update = googleSignInUpdate(rec, googleChanges(rec), GOOGLE, NOW);
    assert.deepEqual(update.$set, { providers: ["google"], picture: GOOGLE.picture, emailVerifiedAt: NOW, name: GOOGLE.name });
    assert.deepEqual(Object.keys(update.$unset ?? {}).sort(), ["passwordHash", ...PROFILE_FIELDS].sort());
    assert.deepEqual(update.$inc, { sessionVersion: 1 });
  });
});

describe("new password updates", () => {
  test("a confirmed account keeps its profile; every other session is signed out", () => {
    const rec = record({ name: "Asha", passwordHash: "old", emailVerifiedAt: NOW, providers: ["password"] });
    const update = newPasswordUpdate(rec, "new-hash", NOW);
    assert.deepEqual(update.$set, { passwordHash: "new-hash", providers: ["password"] });
    assert.equal(update.$unset, undefined);
    assert.deepEqual(update.$inc, { sessionVersion: 1 });
  });

  test("a Google-only account (older record) adds a password and keeps its profile", () => {
    const rec = record({ name: "Asha" });
    const update = newPasswordUpdate(rec, "new-hash", NOW);
    assert.deepEqual(update.$set, { passwordHash: "new-hash", providers: ["google", "password"], emailVerifiedAt: NOW });
    assert.equal(update.$unset, undefined);
  });

  test("finishing an unconfirmed sign-up by reset confirms the email and clears what that sign-up typed", () => {
    const rec = record({ name: "Typed by someone", passwordHash: "old", emailVerifiedAt: null, providers: ["password"] });
    const update = newPasswordUpdate(rec, "new-hash", NOW);
    assert.deepEqual(update.$set, { passwordHash: "new-hash", providers: ["password"], emailVerifiedAt: NOW, name: null });
    assert.deepEqual(Object.keys(update.$unset ?? {}).sort(), [...PROFILE_FIELDS].sort());
    assert.deepEqual(update.$inc, { sessionVersion: 1 });
  });
});
