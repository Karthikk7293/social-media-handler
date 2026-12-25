import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
  createEmailToken,
  EMAIL_TOKEN_TTL_MS,
  hashEmailToken,
  isEmailTokenExpired,
  parseEmailToken,
} from "../server/auth/email-tokens.ts";

const NOW = new Date("2026-12-26T10:00:00Z");

test("a token is 32 random bytes in base64url; only its SHA-256 is meant for storage", () => {
  const issued = createEmailToken("verify-email", NOW);
  assert.match(issued.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(Buffer.from(issued.token, "base64url").length, 32);
  assert.equal(issued.tokenHash, createHash("sha256").update(issued.token).digest("base64url"));
  assert.equal(issued.tokenHash, hashEmailToken(issued.token));
  assert.notEqual(issued.tokenHash, issued.token);
  assert.notEqual(createEmailToken("verify-email", NOW).token, issued.token);
});

test("confirm-email links last 24 hours, reset links 1 hour", () => {
  const verify = createEmailToken("verify-email", NOW);
  const reset = createEmailToken("reset-password", NOW);
  assert.equal(verify.purpose, "verify-email");
  assert.equal(verify.createdAt.getTime(), NOW.getTime());
  assert.equal(verify.expiresAt.getTime() - NOW.getTime(), 24 * 3_600_000);
  assert.equal(reset.expiresAt.getTime() - NOW.getTime(), 3_600_000);
  assert.equal(EMAIL_TOKEN_TTL_MS["reset-password"], 3_600_000);
});

test("expiry is exact: the token stops working at its expiry time", () => {
  const { expiresAt } = createEmailToken("reset-password", NOW);
  assert.equal(isEmailTokenExpired(expiresAt, new Date(expiresAt.getTime() - 1)), false);
  assert.equal(isEmailTokenExpired(expiresAt, expiresAt), true);
  assert.equal(isEmailTokenExpired(expiresAt, new Date(expiresAt.getTime() + 1)), true);
});

test("only well-formed tokens are looked up", () => {
  const { token } = createEmailToken("verify-email", NOW);
  assert.equal(parseEmailToken(token), token);
  assert.equal(parseEmailToken(` ${token}\n`), token);
  assert.equal(parseEmailToken(token.slice(1)), null);
  assert.equal(parseEmailToken(`${token}=`), null);
  assert.equal(parseEmailToken(`${token.slice(1)}+`), null);
  assert.equal(parseEmailToken(""), null);
  assert.equal(parseEmailToken(undefined), null);
  assert.equal(parseEmailToken(["a"]), null);
});
