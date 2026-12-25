import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  decideAccount,
  existingAccountFrom,
  NO_CHANGES,
  type AccountDecision,
  type ExistingAccount,
} from "../server/auth/account-linking.ts";

const googleUser = existingAccountFrom({ _id: "u-google", status: "active" });
const verifiedPassword = existingAccountFrom({
  _id: "u-pw",
  status: "active",
  passwordHash: "scrypt$…",
  emailVerifiedAt: new Date("2026-12-01T00:00:00Z"),
  providers: ["password"],
});
const unverifiedPassword = existingAccountFrom({ _id: "u-pending", status: "active", passwordHash: "scrypt$…", providers: ["password"] });
const both = existingAccountFrom({
  _id: "u-both",
  status: "active",
  passwordHash: "scrypt$…",
  emailVerifiedAt: new Date("2026-12-01T00:00:00Z"),
  providers: ["password", "google"],
});
const disabled = (account: ExistingAccount): ExistingAccount => ({ ...account, status: "disabled" });

describe("reading the user record", () => {
  test("users from before passwords existed are Google accounts with a confirmed email", () => {
    assert.deepEqual(googleUser, { userId: "u-google", status: "active", hasPassword: false, emailVerified: true, providers: ["google"] });
  });

  test("a password account is unconfirmed until emailVerifiedAt is set", () => {
    assert.equal(unverifiedPassword.emailVerified, false);
    assert.equal(unverifiedPassword.hasPassword, true);
    assert.deepEqual(unverifiedPassword.providers, ["password"]);
    assert.equal(verifiedPassword.emailVerified, true);
    assert.equal(existingAccountFrom({ _id: "x", status: "active", passwordHash: "" }).hasPassword, false);
  });
});

describe("Google sign-in", () => {
  test("no account: create one, email confirmed", () => {
    assert.deepEqual(decideAccount(null, { kind: "google" }), {
      action: "create",
      provider: "google",
      emailVerified: true,
      sendVerificationEmail: false,
    });
  });

  test("a Google account: sign in, nothing changes", () => {
    assert.deepEqual(decideAccount(googleUser, { kind: "google" }), { action: "sign-in", userId: "u-google", changes: NO_CHANGES });
    assert.deepEqual(decideAccount(both, { kind: "google" }), { action: "sign-in", userId: "u-both", changes: NO_CHANGES });
  });

  test("a confirmed password account: link Google, keep the password and the sessions", () => {
    const decision = decideAccount(verifiedPassword, { kind: "google" });
    assert.deepEqual(decision, { action: "sign-in", userId: "u-pw", changes: { ...NO_CHANGES, addProvider: "google" } });
  });

  test("an unconfirmed password account: Google takes it over (pre-registration hijacking)", () => {
    const decision = decideAccount(unverifiedPassword, { kind: "google" });
    assert.deepEqual(decision, {
      action: "sign-in",
      userId: "u-pending",
      changes: {
        addProvider: "google",
        removeProvider: "password",
        removePassword: true,
        markEmailVerified: true,
        bumpSessionVersion: true,
        revokeEmailTokens: true,
        resetProfile: true,
      },
    });
  });

  test("a turned-off account: denied", () => {
    assert.deepEqual(decideAccount(disabled(verifiedPassword), { kind: "google" }), { action: "deny", reason: "disabled", userId: "u-pw" });
  });
});

describe("password sign-up", () => {
  test("no account: create it unconfirmed and send the confirmation email", () => {
    assert.deepEqual(decideAccount(null, { kind: "password-sign-up" }), {
      action: "create",
      provider: "password",
      emailVerified: false,
      sendVerificationEmail: true,
    });
  });

  test("an existing account of any kind: change nothing, tell the owner by email", () => {
    for (const account of [googleUser, verifiedPassword, unverifiedPassword, both]) {
      const decision = decideAccount(account, { kind: "password-sign-up" });
      assert.equal(decision.action, "notify-existing", account.userId);
    }
    assert.deepEqual(decideAccount(googleUser, { kind: "password-sign-up" }), {
      action: "notify-existing",
      userId: "u-google",
      methods: { google: true, password: false, emailVerified: true },
    });
    assert.deepEqual(decideAccount(unverifiedPassword, { kind: "password-sign-up" }), {
      action: "notify-existing",
      userId: "u-pending",
      methods: { google: false, password: true, emailVerified: false },
    });
  });

  test("a turned-off account: nothing at all", () => {
    assert.deepEqual(decideAccount(disabled(googleUser), { kind: "password-sign-up" }), { action: "ignore", userId: "u-google" });
  });

  test("never creates, signs in or changes an existing account", () => {
    for (const account of [googleUser, verifiedPassword, unverifiedPassword, both, disabled(both)]) {
      const decision: AccountDecision = decideAccount(account, { kind: "password-sign-up" });
      assert.ok(decision.action === "notify-existing" || decision.action === "ignore");
    }
  });
});

describe("password sign-in", () => {
  const signIn = (account: ExistingAccount | null, passwordMatches: boolean) =>
    decideAccount(account, { kind: "password-sign-in", passwordMatches });

  test("the right password on a confirmed account signs in", () => {
    assert.deepEqual(signIn(verifiedPassword, true), { action: "sign-in", userId: "u-pw", changes: NO_CHANGES });
    assert.deepEqual(signIn(both, true), { action: "sign-in", userId: "u-both", changes: NO_CHANGES });
  });

  test("no account, no password and a wrong password get the same answer", () => {
    for (const decision of [signIn(null, false), signIn(googleUser, false), signIn(googleUser, true), signIn(verifiedPassword, false)]) {
      assert.equal(decision.action, "deny");
      assert.equal(decision.action === "deny" && decision.reason, "invalid-credentials");
    }
  });

  test("the right password on an unconfirmed account: confirm your email first", () => {
    assert.deepEqual(signIn(unverifiedPassword, true), { action: "deny", reason: "email-not-verified", userId: "u-pending" });
    const wrong = signIn(unverifiedPassword, false);
    assert.equal(wrong.action === "deny" && wrong.reason, "invalid-credentials");
  });

  test("a turned-off account is only revealed to someone with the password", () => {
    assert.deepEqual(signIn(disabled(verifiedPassword), true), { action: "deny", reason: "disabled", userId: "u-pw" });
    const wrong = signIn(disabled(verifiedPassword), false);
    assert.equal(wrong.action === "deny" && wrong.reason, "invalid-credentials");
  });
});

describe("confirming the email of a password sign-up", () => {
  const confirm = (account: ExistingAccount | null, passwordMatches: boolean) =>
    decideAccount(account, { kind: "confirm-email", passwordMatches });

  test("the link and the sign-up password: confirmed, other links revoked, signed in", () => {
    assert.deepEqual(confirm(unverifiedPassword, true), {
      action: "sign-in",
      userId: "u-pending",
      changes: { ...NO_CHANGES, markEmailVerified: true, revokeEmailTokens: true },
    });
  });

  test("the link alone isn't enough: whoever owns the address may not have chosen the password (pre-registration hijacking)", () => {
    assert.deepEqual(confirm(unverifiedPassword, false), { action: "deny", reason: "invalid-credentials", userId: "u-pending" });
  });

  test("nothing to confirm without a password, or without an account", () => {
    for (const decision of [confirm(null, true), confirm(googleUser, true)]) {
      assert.equal(decision.action === "deny" && decision.reason, "invalid-credentials");
    }
  });

  test("a turned-off account stays off, and only the right password learns that", () => {
    const right = confirm(disabled(unverifiedPassword), true);
    assert.equal(right.action === "deny" && right.reason, "disabled");
    const wrong = confirm(disabled(unverifiedPassword), false);
    assert.equal(wrong.action === "deny" && wrong.reason, "invalid-credentials");
  });
});
