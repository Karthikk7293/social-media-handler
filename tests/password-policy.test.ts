import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  checkPasswordPolicy,
  normalizePassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  passwordLength,
  type PasswordContext,
  type PasswordProblem,
} from "../lib/password-policy.ts";

function problem(password: unknown, context?: PasswordContext): PasswordProblem | null {
  const result = checkPasswordPolicy(password, context);
  return result.ok ? null : result.problem;
}

describe("password policy", () => {
  test("length: 8 to 64 characters, counted as characters, not bytes", () => {
    assert.equal(PASSWORD_MIN_LENGTH, 8);
    assert.equal(PASSWORD_MAX_LENGTH, 64);
    assert.equal(problem("tQ7#mPz"), "too_short");
    assert.equal(problem("tQ7#mPz2"), null);
    assert.equal(problem("violet mango tractor sunrise ".repeat(3).slice(0, 64)), null);
    assert.equal(problem("violet mango tractor sunrise ".repeat(3).slice(0, 65)), "too_long");
    // Five emoji are ten UTF-16 units but five characters.
    assert.equal(passwordLength("🌿🔑🌊🎈🍀"), 5);
    assert.equal(problem("🌿🔑🌊🎈🍀"), "too_short");
    assert.equal(problem("🌿🔑🌊🎈🍀🧭🪁🎲"), null);
    // 64 emoji are 128 UTF-16 units: still within the limit.
    assert.equal(problem("🌿🔑🌊🎈🍀🧭🪁🎲".repeat(8)), null);
    assert.equal(problem("🌿🔑🌊🎈🍀🧭🪁🎲".repeat(8) + "🦉"), "too_long");
  });

  test("missing or not a string", () => {
    assert.equal(problem(""), "missing");
    assert.equal(problem(undefined), "missing");
    assert.equal(problem(1234567890), "missing");
  });

  test("no composition rules: lower-case passphrases and plain digits are fine", () => {
    assert.equal(problem("violet mango tractor"), null);
    assert.equal(problem("8264917354"), null);
    assert.equal(problem("ALLCAPSBUTLONGENOUGH"), null);
  });

  test("common passwords, with digits, symbols and swaps around them", () => {
    for (const password of [
      "password1234",
      "Password2024!",
      "P@ssw0rd2024",
      "iloveyou123",
      "india@12345",
      "Instagram2025",
      "1q2w3e4r5t",
      "123456789a",
      "socialmediahandler",
      "Welcome@12345",
    ]) {
      assert.equal(problem(password), "common", password);
    }
  });

  test("simple patterns", () => {
    for (const password of [
      "aaaaaaaaaa",
      "abababababab",
      "abcabcabcabc",
      "1234567890",
      "0987654321",
      "12345678901",
      "abcdefghijk",
      "qwertyuiop",
      "asdfghjkl;",
      "poiuytrewq",
      "qwertyuiop123",
      "abcdefgh!!",
    ]) {
      assert.equal(problem(password), "pattern", password);
    }
  });

  test("the email address or its local part", () => {
    const context = { email: "Jane.Doe+news@example.com" };
    assert.equal(problem("jane.doe+news@example.com", context), "personal");
    assert.equal(problem("janedoe-rocks-42", context), "personal");
    assert.equal(problem("my jane.doe secret phrase", context), "personal");
    assert.equal(problem("violet mango tractor", context), null);
    // A one- or two-letter local part would block half of all passwords: not checked.
    assert.equal(problem("always alpine river", { email: "al@example.com" }), null);
  });

  test("the name, as the whole password", () => {
    const context = { name: "Ravi Kumar" };
    assert.equal(problem("RaviKumar1990", context), "personal");
    assert.equal(problem("Kumar123456!", context), "personal");
    assert.equal(problem("ravi likes long mountain walks", context), null, "names inside a passphrase are fine");
  });

  test("passwords are NFC-normalized and never trimmed", () => {
    assert.equal(normalizePassword("cafe\u0301"), "caf\u00e9");
    assert.equal(normalizePassword("  spaced  "), "  spaced  ");
  });

  test("every failure has a message for the form", () => {
    const result = checkPasswordPolicy("short");
    assert.equal(result.ok, false);
    assert.match(!result.ok ? result.message : "", /at least 8 characters/);
  });
});
