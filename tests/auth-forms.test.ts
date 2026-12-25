import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  checkEmailReason,
  echoValues,
  formText,
  parseEmailField,
  profileInputFrom,
  signInInputFrom,
  signUpInputFrom,
} from "../lib/auth-forms.ts";
import { latestBirthDateFor, validateProfileDetails } from "../lib/profile.ts";
import { validEmailFrom } from "../server/auth/requirements.ts";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("reading the auth forms", () => {
  test("missing fields and files read as empty text", () => {
    const data = form({ name: "Asha" });
    data.set("upload", new Blob(["x"]), "x.txt");
    assert.equal(formText(data, "name"), "Asha");
    assert.equal(formText(data, "missing"), "");
    assert.equal(formText(data, "upload"), "");
  });

  test("sign-in trims and lower-cases the email, never the password", () => {
    const input = signInInputFrom(form({ email: "  Asha@Example.COM ", password: "  pass word  ", next: "/calendar" }));
    assert.deepEqual(input, { email: "asha@example.com", password: "  pass word  ", next: "/calendar" });
    assert.equal(signInInputFrom(form({})).next, null);
  });

  test("sign-up and profile forms read every field as typed", () => {
    const data = form({ name: " Asha ", email: "a@example.com", password: "secret", dateOfBirth: "1990-05-17", country: "IN", region: "Kerala", designation: "developer" });
    assert.deepEqual(profileInputFrom(data), {
      name: " Asha ",
      dateOfBirth: "1990-05-17",
      country: "IN",
      region: "Kerala",
      designation: "developer",
      designationOther: "",
    });
    assert.equal(signUpInputFrom(data).password, "secret");
    assert.equal(signUpInputFrom(data).email, "a@example.com");
  });

  test("echoed values never include passwords or tokens, skip empty fields and are capped", () => {
    const data = form({ email: "a@example.com", password: "p", currentPassword: "c", newPassword: "n", token: "t", name: "x".repeat(600), region: "" });
    const values = echoValues(data, ["email", "password", "currentPassword", "newPassword", "token", "name", "region"]);
    assert.deepEqual(Object.keys(values).sort(), ["email", "name"]);
    assert.equal(values.name?.length, 500);
  });

  test("one email field: required, normalized, and a real address", () => {
    assert.deepEqual(parseEmailField(" Asha@Example.com "), { ok: true, email: "asha@example.com" });
    assert.equal(parseEmailField("").ok, false);
    assert.equal(parseEmailField(undefined).ok, false);
    assert.equal(parseEmailField("not-an-email").ok, false);
    assert.equal(parseEmailField(`${"a".repeat(250)}@example.com`).ok, false);
  });

  test("/check-email reads anything but reset as a sign-up", () => {
    assert.equal(checkEmailReason("reset"), "reset");
    assert.equal(checkEmailReason("signup"), "signup");
    assert.equal(checkEmailReason("other"), "signup");
    assert.equal(checkEmailReason(null), "signup");
  });
});

describe("profile helpers", () => {
  test("the date input's max is the day 18 years ago (29 February falls back to the 28th)", () => {
    assert.equal(latestBirthDateFor({ year: 2026, month: 12, day: 26 }), "2008-12-26");
    assert.equal(latestBirthDateFor({ year: 2028, month: 2, day: 29 }), "2010-02-28");
    assert.equal(latestBirthDateFor({ year: 2026, month: 1, day: 5 }, 21), "2005-01-05");
  });

  test("Settings validates the details without a date of birth", () => {
    const ok = validateProfileDetails({ name: " Asha ", country: "in", region: "kerala", designation: "other", designationOther: "Podcaster" });
    assert.deepEqual(ok, { ok: true, value: { name: "Asha", country: "IN", region: "Kerala", designation: "other", designationOther: "Podcaster" } });
    assert.equal("dateOfBirth" in (ok.ok ? ok.value : {}), false);

    const bad = validateProfileDetails({ name: "", country: "IN", region: "Atlantis" });
    assert.equal(bad.ok, false);
    if (!bad.ok) {
      assert.ok(bad.errors.name);
      assert.ok(bad.errors.region);
      assert.equal("dateOfBirth" in bad.errors, false);
    }
  });
});

describe("EMAIL_FROM", () => {
  test("a plain address or a name with an address", () => {
    assert.equal(validEmailFrom("noreply@example.com"), true);
    assert.equal(validEmailFrom("Social Media Handler <noreply@example.com>"), true);
    assert.equal(validEmailFrom('"Social Media Handler" <noreply@example.com>'), true);
  });

  test("empty, broken or header-injecting values are refused", () => {
    assert.equal(validEmailFrom(undefined), false);
    assert.equal(validEmailFrom(""), false);
    assert.equal(validEmailFrom("noreply"), false);
    assert.equal(validEmailFrom("Name <noreply>"), false);
    assert.equal(validEmailFrom("Name <noreply@example.com>\r\nBcc: x@example.com"), false);
    assert.equal(validEmailFrom(`${"a".repeat(320)}@example.com`), false);
  });
});
