import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  checkNewPassword,
  countInPwnedRange,
  DEFAULT_SCRYPT_PARAMS,
  dummyVerifyPassword,
  hashPassword,
  needsRehash,
  parsePasswordHash,
  pwnedPasswordCount,
  pwnedRangeQuery,
  scryptMaxmem,
  verifyPassword,
  type FetchLike,
} from "../server/auth/password.ts";

/** Small N keeps the suite fast; verify reads the parameters from the stored string. */
const FAST = { params: { log2N: 10, r: 8, p: 1 } };
const PASSWORD = "violet mango tractor sunrise";

describe("password hashing", () => {
  test("round-trips, and a wrong password fails", async () => {
    const stored = await hashPassword(PASSWORD, FAST);
    assert.match(stored, /^scrypt\$ln=10,r=8,p=1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/);
    assert.equal(await verifyPassword(PASSWORD, stored), true);
    assert.equal(await verifyPassword(`${PASSWORD} `, stored), false, "nothing is trimmed");
    assert.equal(await verifyPassword("Violet mango tractor sunrise", stored), false);
    assert.equal(await verifyPassword("", stored), false);
  });

  test("every hash has its own salt", async () => {
    const a = await hashPassword(PASSWORD, FAST);
    const b = await hashPassword(PASSWORD, FAST);
    assert.notEqual(a, b);
    assert.equal(await verifyPassword(PASSWORD, b), true);
  });

  test("Unicode is normalized (NFC): a precomposed and a combining é are the same password", async () => {
    const stored = await hashPassword("caf\u00e9 au lait matin", FAST);
    assert.equal(await verifyPassword("cafe\u0301 au lait matin", stored), true);
  });

  test("a tampered hash, salt or parameter fails", async () => {
    const stored = await hashPassword(PASSWORD, FAST);
    const [prefix, params, salt, hash] = stored.split("$");
    const flip = (s: string) => (s[0] === "A" ? "B" : "A") + s.slice(1);

    assert.equal(await verifyPassword(PASSWORD, [prefix, params, salt, flip(hash)].join("$")), false);
    assert.equal(await verifyPassword(PASSWORD, [prefix, params, flip(salt), hash].join("$")), false);
    assert.equal(await verifyPassword(PASSWORD, [prefix, "ln=10,r=4,p=1", salt, hash].join("$")), false);
    assert.equal(await verifyPassword(PASSWORD, [prefix, "ln=11,r=8,p=1", salt, hash].join("$")), false);
  });

  test("malformed or out-of-bounds strings don't parse", async () => {
    const stored = await hashPassword(PASSWORD, FAST);
    const [, , salt, hash] = stored.split("$");
    for (const bad of [
      "",
      "plain-text-password",
      `bcrypt$ln=10,r=8,p=1$${salt}$${hash}`,
      `scrypt$ln=10,r=8$${salt}$${hash}`,
      `scrypt$ln=10,r=8,p=1$${salt}$${hash}$extra`,
      `scrypt$ln=25,r=8,p=1$${salt}$${hash}`, // would need gigabytes
      `scrypt$ln=10,r=99,p=1$${salt}$${hash}`,
      `scrypt$ln=10,r=8,p=1$${salt}$${hash.slice(0, 10)}`, // too short
      `scrypt$ln=10,r=8,p=1$${salt}$${hash}=`, // padding is not base64url
      `scrypt$ln=10,r=8,p=1$${salt}$${hash.slice(0, -1)}B`, // non-canonical final character
    ]) {
      assert.equal(parsePasswordHash(bad), null, bad);
    }
    assert.equal(parsePasswordHash(null), null);
    assert.equal(parsePasswordHash(42), null);
  });

  test("parses the parameters it wrote", async () => {
    const parsed = parsePasswordHash(await hashPassword(PASSWORD, { params: { log2N: 11, r: 4, p: 2 } }));
    assert.deepEqual(parsed?.params, { log2N: 11, r: 4, p: 2 });
    assert.equal(parsed?.salt.length, 16);
    assert.equal(parsed?.hash.length, 32);
  });

  test("needsRehash: only a hash with today's parameters is current", async () => {
    const weak = await hashPassword(PASSWORD, FAST);
    assert.equal(needsRehash(weak), true);
    assert.equal(needsRehash(weak, FAST.params), false);
    assert.equal(needsRehash(weak, { ...FAST.params, r: 16 }), true);
    assert.equal(needsRehash(null), true);
    assert.equal(needsRehash("garbage"), true);
  });

  test("OWASP's parameters by default, with enough maxmem for Node to run them", async () => {
    assert.deepEqual({ ...DEFAULT_SCRYPT_PARAMS }, { log2N: 17, r: 8, p: 1 });
    assert.ok(scryptMaxmem(DEFAULT_SCRYPT_PARAMS) > 128 * 8 * 2 ** 17, "Node's default 32 MiB is not enough");
    const stored = await hashPassword(PASSWORD);
    assert.match(stored, /^scrypt\$ln=17,r=8,p=1\$/);
    assert.equal(needsRehash(stored), false);
    assert.equal(await verifyPassword(PASSWORD, stored), true);
  });

  test("no account or no password still does the work, and fails", async () => {
    assert.equal(await dummyVerifyPassword(PASSWORD), false);
    assert.equal(await verifyPassword(PASSWORD, null), false);
    assert.equal(await verifyPassword(PASSWORD, undefined), false);
  });

  test("refuses to hash with parameters outside the bounds", async () => {
    await assert.rejects(hashPassword(PASSWORD, { params: { log2N: 30, r: 8, p: 1 } }), /out of range/);
  });
});

describe("Have I Been Pwned range check", () => {
  // SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
  const SUFFIX = "1E4C9B93F3F0682250B6CF8331B7EE68FD8";

  test("sends only the first 5 characters of the SHA-1", () => {
    assert.deepEqual(pwnedRangeQuery("password"), { prefix: "5BAA6", suffix: SUFFIX });
  });

  test("reads the count for the suffix; padding lines count 0", () => {
    const body = [`0018A45C4D1DEF81644B54AB7F969B88D65:1`, `${SUFFIX}:10434004`, `00D4F6E8FA6EECAD2A3AA415EEC418D38EC:0`].join("\r\n");
    assert.equal(countInPwnedRange(body, SUFFIX), 10_434_004);
    assert.equal(countInPwnedRange(body.toLowerCase(), SUFFIX), 10_434_004);
    assert.equal(countInPwnedRange(body, "00D4F6E8FA6EECAD2A3AA415EEC418D38EC"), 0);
    assert.equal(countInPwnedRange(body, "FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF"), 0);
    assert.equal(countInPwnedRange("", SUFFIX), 0);
  });

  test("asks with padding, and the password never leaves in the request", async () => {
    let seen: { url: string; headers: Headers } | null = null;
    const fakeFetch: FetchLike = async (url, init) => {
      seen = { url, headers: new Headers(init.headers) };
      return new Response(`${SUFFIX}:3\n`, { status: 200 });
    };
    assert.equal(await pwnedPasswordCount("password", { fetch: fakeFetch }), 3);
    const request = seen as { url: string; headers: Headers } | null;
    assert.equal(request?.url, "https://api.pwnedpasswords.com/range/5BAA6");
    assert.equal(request?.headers.get("Add-Padding"), "true");
    assert.ok(!request?.url.includes(SUFFIX));
  });

  test("fails open: errors, bad statuses and timeouts give null", async () => {
    const throwing: FetchLike = async () => {
      throw new TypeError("fetch failed");
    };
    const unavailable: FetchLike = async () => new Response("", { status: 503 });
    const hanging: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
    assert.equal(await pwnedPasswordCount("password", { fetch: throwing }), null);
    assert.equal(await pwnedPasswordCount("password", { fetch: unavailable }), null);
    assert.equal(await pwnedPasswordCount("password", { fetch: hanging, timeoutMs: 20 }), null);
  });

  test("checkNewPassword: policy first, then the breach list", async () => {
    let calls = 0;
    const breached: FetchLike = async (url) => {
      calls++;
      const { prefix, suffix } = pwnedRangeQuery(PASSWORD);
      assert.ok(url.endsWith(prefix));
      return new Response(`${suffix}:2`, { status: 200 });
    };
    const result = await checkNewPassword(PASSWORD, {}, { fetch: breached });
    assert.equal(result.ok, false);
    assert.equal(!result.ok && result.problem, "breached");

    const tooShort = await checkNewPassword("short", {}, { fetch: breached });
    assert.equal(!tooShort.ok && tooShort.problem, "too_short");
    assert.equal(calls, 1, "a password the policy rejects is never sent");

    const skipped = await checkNewPassword(PASSWORD, {}, { fetch: breached, pwnedCheck: false });
    assert.equal(skipped.ok, true);
    assert.equal(calls, 1);

    const down: FetchLike = async () => new Response("", { status: 500 });
    assert.equal((await checkNewPassword(PASSWORD, {}, { fetch: down })).ok, true, "an outage never blocks sign-up");
  });
});
