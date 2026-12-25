import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  clientIp,
  decideThrottle,
  ipSubject,
  retryAfterMinutes,
  slidingEstimate,
  THROTTLE_RULES,
  throttleKey,
  windowIndex,
  windowStartMs,
  type ThrottleRule,
  type WindowCounts,
} from "../server/auth/throttle.ts";

const SECRET = "test-secret-that-is-at-least-32-characters";
const MINUTE = 60_000;

describe("throttle keys", () => {
  test("the limits from the brief", () => {
    assert.deepEqual(THROTTLE_RULES["signin-email"], { limit: 5, windowMs: 15 * MINUTE });
    assert.deepEqual(THROTTLE_RULES["signin-ip"], { limit: 30, windowMs: 15 * MINUTE });
    assert.deepEqual(THROTTLE_RULES["signup-ip"], { limit: 20, windowMs: 15 * MINUTE });
    assert.deepEqual(THROTTLE_RULES["email-send"], { limit: 3, windowMs: 60 * MINUTE });
    assert.deepEqual(THROTTLE_RULES["token-ip"], { limit: 20, windowMs: 15 * MINUTE });
  });

  test("keys are keyed hashes: stable, per kind, per secret, and hold no email or IP", () => {
    const key = throttleKey(SECRET, "signin-email", "person@example.com");
    assert.match(key ?? "", /^[A-Za-z0-9_-]{43}$/);
    assert.equal(throttleKey(SECRET, "signin-email", "  Person@Example.COM "), key, "emails compare trimmed, any case");
    assert.notEqual(throttleKey(SECRET, "email-send", "person@example.com"), key);
    assert.notEqual(throttleKey(`${SECRET}-other`, "signin-email", "person@example.com"), key);
    assert.ok(!key?.includes("person"));

    const ipKey = throttleKey(SECRET, "signin-ip", "203.0.113.7");
    assert.ok(ipKey && !ipKey.includes("203"));
    assert.equal(throttleKey(SECRET, "signin-ip", "not an ip"), null);
    assert.equal(throttleKey(SECRET, "signin-email", "   "), null);
    assert.throws(() => throttleKey("", "signin-ip", "203.0.113.7"), /secret/);
  });

  test("IPv6 addresses count per /64; IPv4 per address", () => {
    const a = throttleKey(SECRET, "signin-ip", "2001:db8:1:2:aaaa::1");
    const b = throttleKey(SECRET, "signin-ip", "2001:db8:1:2:bbbb:cccc:dddd:eeee");
    const c = throttleKey(SECRET, "signin-ip", "2001:db8:1:3::1");
    assert.equal(a, b);
    assert.notEqual(a, c);
    assert.notEqual(throttleKey(SECRET, "signin-ip", "203.0.113.7"), throttleKey(SECRET, "signin-ip", "203.0.113.8"));
  });

  test("ipSubject normalizes the forms addresses arrive in", () => {
    assert.equal(ipSubject("203.0.113.7"), "203.0.113.7");
    assert.equal(ipSubject(" 203.0.113.7 "), "203.0.113.7");
    assert.equal(ipSubject("::ffff:203.0.113.7"), "203.0.113.7");
    assert.equal(ipSubject("2001:db8:1:2:3:4:5:6"), "2001:db8:1:2::/64");
    assert.equal(ipSubject("2001:DB8::1"), "2001:db8:0:0::/64");
    assert.equal(ipSubject("[2001:db8::1]"), "2001:db8:0:0::/64");
    assert.equal(ipSubject("fe80::1%eth0"), "fe80:0:0:0::/64");
    assert.equal(ipSubject("::1"), "0:0:0:0::/64");
    assert.equal(ipSubject("not-an-ip"), null);
    assert.equal(ipSubject("999.1.1.1"), null);
    assert.equal(ipSubject(""), null);
  });

  test("clientIp takes the first x-forwarded-for entry, then x-real-ip", () => {
    assert.equal(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" })), "203.0.113.7");
    assert.equal(clientIp(new Headers({ "x-real-ip": "2001:db8::1" })), "2001:db8::1");
    assert.equal(clientIp(new Headers({ "x-forwarded-for": "garbage" })), null);
    assert.equal(clientIp(new Headers()), null);
  });
});

describe("throttle decisions", () => {
  const rule: ThrottleRule = { limit: 5, windowMs: 15 * MINUTE };
  const start = windowStartMs(1_000, rule.windowMs);

  test("windows are fixed slices of time", () => {
    assert.equal(windowIndex(start, rule.windowMs), 1_000);
    assert.equal(windowIndex(start + rule.windowMs - 1, rule.windowMs), 1_000);
    assert.equal(windowIndex(start + rule.windowMs, rule.windowMs), 1_001);
  });

  test("the previous window fades out as the current one goes on", () => {
    const counts = { current: 2, previous: 10 };
    assert.equal(slidingEstimate(counts, start, rule.windowMs), 12);
    assert.equal(slidingEstimate(counts, start + rule.windowMs / 4, rule.windowMs), 9.5);
  });

  test("five attempts are allowed, the sixth is not", () => {
    // What the repository does: count each allowed attempt, nothing for refused ones.
    const counts: WindowCounts = { current: 0, previous: 0 };
    const results: boolean[] = [];
    for (let i = 0; i < 7; i++) {
      const decision = decideThrottle(rule, counts, start + i * 1_000);
      if (decision.allowed) counts.current++;
      results.push(decision.allowed);
    }
    assert.deepEqual(results, [true, true, true, true, true, false, false]);
  });

  test("blocked by this window: wait until it has faded enough in the next one", () => {
    const decision = decideThrottle(rule, { current: 5, previous: 0 }, start + rule.windowMs / 2);
    assert.equal(decision.allowed, false);
    // Next window: 5 * (1 - g) + 1 <= 5 when g >= 0.2, so 0.5 + 0.2 windows from now.
    assert.ok(Math.abs(decision.retryAfterMs - 0.7 * rule.windowMs) <= 1, String(decision.retryAfterMs));
    assert.equal(retryAfterMinutes(decision), 11);
    assert.equal(decideThrottle(rule, { current: 0, previous: 5 }, start + rule.windowMs * 0.2 + 1).allowed, true);
  });

  test("blocked by the previous window: wait until it has faded enough in this one", () => {
    const now = start + rule.windowMs / 4;
    const decision = decideThrottle(rule, { current: 0, previous: 10 }, now);
    assert.equal(decision.allowed, false);
    // 10 * (1 - f) + 0 + 1 <= 5 when f >= 0.6.
    assert.ok(Math.abs(decision.retryAfterMs - 0.35 * rule.windowMs) <= 1, String(decision.retryAfterMs));
    assert.equal(decideThrottle(rule, { current: 0, previous: 10 }, start + 0.6 * rule.windowMs + 1).allowed, true);
  });

  test("an allowed attempt has nothing to wait for; minutes round up", () => {
    assert.deepEqual(decideThrottle(rule, { current: 0, previous: 0 }, start), { allowed: true, retryAfterMs: 0 });
    assert.equal(retryAfterMinutes({ allowed: false, retryAfterMs: 1 }), 1);
    assert.equal(retryAfterMinutes({ allowed: false, retryAfterMs: 60_001 }), 2);
  });
});
