import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  ACCOUNT_RANGES,
  DEFAULT_PLAN,
  HONEYPOT_FIELD,
  RATE_LIMIT,
  SIGNUP_LIMITS,
  clientIpFrom,
  echoValues,
  isHoneypotHit,
  isRateLimited,
  normalizeEmail,
  normalizeText,
  rateLimitWindowStart,
  readSignupForm,
  validateSignup,
  type SignupRaw,
} from "../lib/waitlist-schema.ts";
import { PLANS } from "../lib/pricing.ts";

function raw(partial: Partial<SignupRaw> = {}): SignupRaw {
  return {
    name: "Ada Lovelace",
    email: "ada@example.com",
    company: "",
    accounts: "4-15",
    plan: "pro",
    agree: "on",
    website: "",
    ...partial,
  };
}

describe("normalization", () => {
  test("text is trimmed, collapsed and stripped of control characters", () => {
    assert.equal(normalizeText("  Ada \n\t Lovelace\u0000 "), "Ada Lovelace");
    assert.equal(normalizeText("   "), "");
  });

  test("email is trimmed and lower-cased", () => {
    assert.equal(normalizeEmail("  Ada@Example.COM "), "ada@example.com");
  });
});

describe("validateSignup", () => {
  test("accepts a complete sign-up and normalizes it", () => {
    const result = validateSignup(raw({ name: "  Ada   Lovelace ", email: " ADA@Example.com ", company: "  Analytical  Engines " }));
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.data.name, "Ada Lovelace");
    assert.equal(result.data.email, "ada@example.com");
    assert.equal(result.data.company, "Analytical Engines");
    assert.equal(result.data.accounts, "4-15");
    assert.equal(result.data.plan, "pro");
  });

  test("company is optional and stored as null when empty", () => {
    const result = validateSignup(raw({ company: "   " }));
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.data.company, null);
  });

  test("a missing plan falls back to the default", () => {
    const result = validateSignup(raw({ plan: "" }));
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.data.plan, DEFAULT_PLAN);
  });

  test("every plan on the pricing page and every account range is accepted", () => {
    for (const plan of PLANS) assert.equal(validateSignup(raw({ plan: plan.id })).ok, true, plan.id);
    for (const range of ACCOUNT_RANGES) assert.equal(validateSignup(raw({ accounts: range.value })).ok, true, range.value);
  });

  test("reports one message per field and echoes what was typed", () => {
    const result = validateSignup(raw({ name: " ", email: "not-an-email", accounts: "", plan: "gold", agree: "" }));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.deepEqual(Object.keys(result.fieldErrors).sort(), ["accounts", "agree", "email", "name", "plan"]);
    assert.match(result.fieldErrors.email ?? "", /valid email/);
    assert.equal(result.values.email, "not-an-email");
    assert.equal(result.values.plan, "gold");
    assert.equal(result.values.agree, false);
  });

  test("an empty email asks for one rather than calling it invalid", () => {
    const result = validateSignup(raw({ email: "   " }));
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.fieldErrors.email, "Enter your work email.");
  });

  test("length limits", () => {
    const long = validateSignup(
      raw({
        name: "a".repeat(SIGNUP_LIMITS.name + 1),
        company: "c".repeat(SIGNUP_LIMITS.company + 1),
        email: `${"e".repeat(SIGNUP_LIMITS.email)}@example.com`,
      }),
    );
    assert.equal(long.ok, false);
    if (long.ok) return;
    assert.ok(long.fieldErrors.name);
    assert.ok(long.fieldErrors.company);
    assert.ok(long.fieldErrors.email);
    // Echoed values are capped, so a huge submission isn't sent back whole.
    const huge = echoValues(raw({ name: "x".repeat(100_000) }));
    assert.ok(huge.name.length <= SIGNUP_LIMITS.name + 50);
  });

  test("the terms box must be ticked", () => {
    for (const agree of ["on", "yes", "true", " ON "]) assert.equal(validateSignup(raw({ agree })).ok, true, agree);
    for (const agree of ["", "off", "no"]) assert.equal(validateSignup(raw({ agree })).ok, false, agree);
  });
});

describe("form reading and the honeypot", () => {
  test("reads FormData fields as strings, missing ones as empty", () => {
    const form = new FormData();
    form.set("name", "Ada");
    form.set("email", "ada@example.com");
    form.set("company", new Blob(["file"]));
    const values = readSignupForm(form);
    assert.equal(values.name, "Ada");
    assert.equal(values.company, "");
    assert.equal(values.accounts, "");
    assert.equal(values.website, "");
  });

  test("anything in the hidden field marks a bot", () => {
    const form = new FormData();
    form.set(HONEYPOT_FIELD, "https://spam.example");
    assert.equal(isHoneypotHit(readSignupForm(form)), true);
    assert.equal(isHoneypotHit(raw()), false);
    assert.equal(isHoneypotHit(raw({ website: "  " })), false);
  });
});

describe("rate limiting helpers", () => {
  test("client IP prefers x-real-ip, then the first forwarded address", () => {
    assert.equal(clientIpFrom(new Headers({ "x-real-ip": "203.0.113.9", "x-forwarded-for": "198.51.100.1" })), "203.0.113.9");
    assert.equal(clientIpFrom(new Headers({ "x-forwarded-for": " 198.51.100.1 , 10.0.0.1" })), "198.51.100.1");
    assert.equal(clientIpFrom(new Headers()), null);
    assert.equal(clientIpFrom(new Headers({ "x-real-ip": "x".repeat(65) })), null);
  });

  test("the window is one hour and the sixth attempt is refused", () => {
    const now = new Date("2026-12-23T12:00:00Z");
    assert.equal(rateLimitWindowStart(now).toISOString(), "2026-12-23T11:00:00.000Z");
    assert.equal(RATE_LIMIT.max, 5);
    assert.equal(isRateLimited(4), false);
    assert.equal(isRateLimited(5), true);
  });
});
