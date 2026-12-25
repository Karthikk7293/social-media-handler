import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { decryptWith, encryptWith, parseKey } from "../server/security/crypto.ts";
import { formatCompact, formatDelta, formatPercent, percentChange } from "../lib/format.ts";
import { addDays, daysBetween, parseRange, periodsFor } from "../lib/range.ts";
import { countChars, isPlatform } from "../lib/platforms/meta.ts";
import { safeReturnTo } from "../server/auth/return-to.ts";
import { signOAuthState, signSession, verifyOAuthState, verifySession } from "../server/auth/token.ts";
import { hashSeed, rngFor, seededRandom } from "../server/demo/random.ts";

test("token encryption round-trips and rejects tampering", () => {
  const key = parseKey(randomBytes(32).toString("base64"));
  const sealed = encryptWith(key, "EAAG-secret-token");
  assert.notEqual(sealed, "EAAG-secret-token");
  assert.equal(decryptWith(key, sealed), "EAAG-secret-token");
  assert.notEqual(encryptWith(key, "same"), encryptWith(key, "same"), "random IV per value");

  const parts = sealed.split(".");
  parts[3] = Buffer.from("tampered").toString("base64url");
  assert.throws(() => decryptWith(key, parts.join(".")));

  const otherKey = parseKey(randomBytes(32).toString("base64"));
  assert.throws(() => decryptWith(otherKey, sealed));
});

test("encryption key must be 32 bytes", () => {
  assert.throws(() => parseKey(randomBytes(16).toString("base64")), /32 bytes/);
});

test("number formatting", () => {
  assert.equal(formatCompact(1284), "1,284");
  assert.equal(formatCompact(12_900), "12.9K");
  assert.equal(formatCompact(4_200_000), "4.2M");
  assert.equal(formatCompact(null), "—");
  assert.equal(formatPercent(0.0423), "4.2%");
  assert.equal(percentChange(110, 100), 0.1);
  assert.equal(percentChange(5, 0), null);
  assert.equal(formatDelta(0.125), "+12.5%");
  assert.equal(formatDelta(-0.031), "−3.1%");
  assert.equal(formatDelta(null), "—");
});

test("date ranges end yesterday and have a same-length previous period", () => {
  assert.equal(parseRange("7"), 7);
  assert.equal(parseRange("13"), 30);
  assert.equal(parseRange(undefined), 30);
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(daysBetween("2026-12-30", "2027-01-02").length, 4);

  const { current, previous } = periodsFor(7, new Date("2026-12-23T10:00:00Z"));
  assert.deepEqual(current, { since: "2026-12-16", until: "2026-12-22" });
  assert.deepEqual(previous, { since: "2026-12-09", until: "2026-12-15" });
});

test("X counts links as 23 characters", () => {
  assert.equal(countChars("x", "hello"), 5);
  assert.equal(countChars("x", "see https://example.com/a/very/long/path?with=query ok"), 4 + 23 + 3);
  assert.equal(countChars("instagram", "see https://example.com"), 23);
  assert.equal(countChars("facebook", "🌿🌿"), 2);
  assert.ok(isPlatform("youtube"));
  assert.ok(!isPlatform("tiktok"));
});

test("post-login redirects stay on this site", () => {
  assert.equal(safeReturnTo("/compose?id=1"), "/compose?id=1");
  assert.equal(safeReturnTo("https://evil.example"), "/dashboard");
  assert.equal(safeReturnTo("//evil.example"), "/dashboard");
  assert.equal(safeReturnTo("/\\evil.example"), "/dashboard");
  assert.equal(safeReturnTo(null), "/dashboard");
});

test("session and OAuth state tokens", async () => {
  const secret = randomBytes(32).toString("base64");
  const claims = { userId: "u-1", email: "owner@example.com", name: "Owner", picture: null, version: 3 };
  const token = await signSession(claims, secret);
  assert.deepEqual(await verifySession(token, secret), claims);
  assert.equal(await verifySession(token, "another-secret-another-secret-123"), null);
  assert.equal(await verifySession(undefined, secret), null);

  const state = await signOAuthState({ purpose: "signin", state: "abc", codeVerifier: "v" }, secret);
  assert.equal(await verifySession(state, secret), null, "a state token is not a session");
  const payload = await verifyOAuthState(state, secret);
  assert.equal(payload?.state, "abc");
  assert.equal(await verifyOAuthState(token, secret), null, "a session is not a state token");
});

test("demo randomness is deterministic", () => {
  const a = seededRandom(42);
  const b = seededRandom(42);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  assert.equal(hashSeed("instagram"), hashSeed("instagram"));
  const r = rngFor("x");
  for (let i = 0; i < 100; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1);
  }
});

test("post-login redirects can't leave the site through tabs, newlines or backslashes", () => {
  for (const evil of ["/\t/evil.com", "/\n/evil.com", "/\\evil.com", "//evil.com", "/%09/evil.com".replace("%09", "\t"), "https://evil.com", "/\r\n/evil.com"]) {
    assert.equal(safeReturnTo(evil), "/dashboard", JSON.stringify(evil));
  }
  assert.equal(safeReturnTo("/posts?status=draft#top"), "/posts?status=draft#top");
  assert.equal(safeReturnTo("/a/../inbox"), "/inbox");
});
