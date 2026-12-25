import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  ageOn,
  calendarDateIn,
  COUNTRIES,
  countryName,
  DESIGNATIONS,
  designationLabel,
  FEATURED_COUNTRIES,
  INDIAN_STATES,
  isAdult,
  isEmailAddress,
  MIN_AGE,
  parseCalendarDate,
  parseDateOfBirth,
  regionsFor,
  US_STATES,
  validateProfile,
  validateSignUp,
  type CalendarDate,
  type SignUpInput,
} from "../lib/profile.ts";

const TODAY: CalendarDate = { year: 2026, month: 12, day: 26 };
const d = (value: string) => parseCalendarDate(value) as CalendarDate;

const valid: SignUpInput = {
  name: "  Ada   Lovelace ",
  email: " Ada.Lovelace@Example.COM ",
  password: "violet mango tractor sunrise",
  dateOfBirth: "1990-05-17",
};

function errorsFor(input: SignUpInput): Record<string, string> {
  const result = validateSignUp(input, { today: TODAY });
  return result.ok ? {} : result.errors;
}

describe("lists", () => {
  test("designations: about a dozen, stable unique ids, Other last", () => {
    const ids = DESIGNATIONS.map((x) => x.id);
    assert.ok(ids.length >= 10 && ids.length <= 12);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(ids.at(-1), "other");
    assert.ok(ids.every((id) => /^[a-z]+(?:-[a-z]+)*$/.test(id)));
    assert.equal(designationLabel("creator"), "Content creator / Influencer");
    assert.equal(designationLabel("other", "Podcaster"), "Podcaster");
    assert.equal(designationLabel(null), null);
  });

  test("countries: every ISO 3166-1 alpha-2 code with an English name, sorted, India featured", () => {
    assert.equal(COUNTRIES.length, 249);
    assert.equal(new Set(COUNTRIES.map((c) => c.code)).size, 249);
    assert.ok(COUNTRIES.every((c) => /^[A-Z]{2}$/.test(c.code) && c.name.length > 0));
    for (let i = 1; i < COUNTRIES.length; i++) {
      assert.ok(COUNTRIES[i - 1].name.localeCompare(COUNTRIES[i].name, "en", { sensitivity: "base" }) <= 0);
    }
    assert.equal(countryName("IN"), "India");
    assert.equal(countryName("US"), "United States");
    assert.equal(countryName("ZZ"), null);
    assert.deepEqual(FEATURED_COUNTRIES[0], { code: "IN", name: "India" });
  });

  test("regions: India's 28 states and 8 union territories, the US's 50 states and DC", () => {
    assert.equal(INDIAN_STATES.length, 36);
    assert.equal(new Set(INDIAN_STATES).size, 36);
    for (const name of ["Odisha", "Telangana", "Ladakh", "Puducherry", "Dadra and Nagar Haveli and Daman and Diu"]) {
      assert.ok((INDIAN_STATES as readonly string[]).includes(name), name);
    }
    assert.equal(US_STATES.length, 51);
    assert.equal(new Set(US_STATES).size, 51);
    assert.ok((US_STATES as readonly string[]).includes("District of Columbia"));
    assert.equal(regionsFor("IN"), INDIAN_STATES);
    assert.equal(regionsFor("US"), US_STATES);
    assert.equal(regionsFor("GB"), null);
    assert.equal(regionsFor(null), null);
  });
});

describe("dates and age", () => {
  test("parses real YYYY-MM-DD dates only", () => {
    assert.deepEqual(parseCalendarDate("2000-02-29"), { year: 2000, month: 2, day: 29 });
    assert.equal(parseCalendarDate("2007-02-29"), null, "2007 isn't a leap year");
    assert.equal(parseCalendarDate("1900-02-29"), null, "1900 isn't a leap year");
    assert.equal(parseCalendarDate("2026-13-01"), null);
    assert.equal(parseCalendarDate("2026-04-31"), null);
    assert.equal(parseCalendarDate("2026-00-10"), null);
    assert.equal(parseCalendarDate("26/12/2000"), null);
    assert.equal(parseCalendarDate("2000-1-5"), null);
    assert.equal(parseCalendarDate(20000105), null);
  });

  test("age is exact on the birthday", () => {
    assert.equal(MIN_AGE, 18);
    assert.equal(ageOn(d("2008-12-26"), TODAY), 18);
    assert.equal(ageOn(d("2008-12-27"), TODAY), 17);
    assert.equal(isAdult(d("2008-12-26"), TODAY), true);
    assert.equal(isAdult(d("2008-12-27"), TODAY), false);
    assert.equal(ageOn(d("1990-05-17"), TODAY), 36);
  });

  test("born on 29 February: a year older on 1 March when there's no 29th", () => {
    const leapling = d("2008-02-29");
    assert.equal(ageOn(leapling, d("2026-02-28")), 17);
    assert.equal(ageOn(leapling, d("2026-03-01")), 18);
    assert.equal(isAdult(leapling, d("2026-02-28")), false);
    assert.equal(isAdult(leapling, d("2026-03-01")), true);
    assert.equal(ageOn(leapling, d("2028-02-29")), 20);
  });

  test("date of birth: required, real, not in the future, not before 1900, 18 or older", () => {
    assert.deepEqual(parseDateOfBirth("2008-12-26", TODAY), { ok: true, date: d("2008-12-26"), value: "2008-12-26" });
    const message = (value: unknown) => {
      const r = parseDateOfBirth(value, TODAY);
      return r.ok ? null : r.error;
    };
    assert.match(message("") ?? "", /Enter your date of birth/);
    assert.match(message(undefined) ?? "", /Enter your date of birth/);
    assert.match(message("2007-02-29") ?? "", /real date/);
    assert.match(message("2026-12-27") ?? "", /future/);
    assert.match(message("2030-01-01") ?? "", /future/);
    assert.match(message("1899-12-31") ?? "", /after 1900/);
    assert.match(message("2008-12-27") ?? "", /18 or older/);
    assert.equal(message("1900-01-01"), null);
  });

  test("today depends on the time zone", () => {
    const instant = new Date("2026-12-26T20:00:00Z");
    assert.deepEqual(calendarDateIn(instant), { year: 2026, month: 12, day: 26 });
    assert.deepEqual(calendarDateIn(instant, "Asia/Kolkata"), { year: 2026, month: 12, day: 27 });
  });
});

describe("sign-up validation", () => {
  test("a valid sign-up is normalized: name tidied, email lower-cased, password untouched", () => {
    const result = validateSignUp({ ...valid, password: " violet mango tractor sunrise " }, { today: TODAY });
    assert.equal(result.ok, true);
    assert.deepEqual(result.ok && result.value, {
      name: "Ada Lovelace",
      email: "ada.lovelace@example.com",
      password: " violet mango tractor sunrise ",
      dateOfBirth: "1990-05-17",
      country: null,
      region: null,
      designation: null,
      designationOther: null,
    });
  });

  test("every required field reports its own error; optional ones don't", () => {
    const errors = errorsFor({});
    assert.deepEqual(Object.keys(errors).sort(), ["dateOfBirth", "email", "name", "password"]);
    assert.match(errors.name, /Enter your name/);
    assert.match(errors.email, /Enter your email/);
    assert.match(errors.password, /Enter a password/);
  });

  test("form values that aren't strings count as empty", () => {
    const errors = errorsFor({ name: 42, email: ["a@b.co"], password: null, dateOfBirth: {} });
    assert.deepEqual(Object.keys(errors).sort(), ["dateOfBirth", "email", "name", "password"]);
  });

  test("name: 1 to 80 characters after tidying", () => {
    assert.match(errorsFor({ ...valid, name: " \u0000 " }).name ?? "", /Enter your name/);
    assert.match(errorsFor({ ...valid, name: "x".repeat(81) }).name ?? "", /under 80/);
    assert.equal(errorsFor({ ...valid, name: "x".repeat(80) }).name, undefined);
  });

  test("email: a plain address, at most 254 characters", () => {
    for (const bad of ["no-at-sign", "a@b", "a@-b.com", "a@b-.com", "a..b@example.com", ".a@example.com", "a.@example.com", "a b@example.com", "a@example.c0m", `${"x".repeat(65)}@example.com`]) {
      assert.ok(errorsFor({ ...valid, email: bad }).email, bad);
    }
    assert.match(errorsFor({ ...valid, email: `${"x".repeat(64)}@${"d".repeat(63)}.${"e".repeat(63)}.${"f".repeat(63)}.com` }).email ?? "", /too long/);
    assert.equal(isEmailAddress("first.last+tag@sub.example.co.in"), true);
    assert.equal(isEmailAddress("user@xn--80ak6aa92e.com"), true);
    assert.equal(isEmailAddress("user@example.xn--p1ai"), true);
  });

  test("password: the shared policy, with the email and name as context", () => {
    assert.match(errorsFor({ ...valid, password: "short" }).password ?? "", /at least 10/);
    assert.match(errorsFor({ ...valid, password: "ada.lovelace-rules" }).password ?? "", /email address or name/);
    assert.match(errorsFor({ ...valid, password: "AdaLovelace1815" }).password ?? "", /email address or name/);
    assert.match(errorsFor({ ...valid, password: "Password2024!" }).password ?? "", /too common/);
  });

  test("date of birth: 18 on the day is fine, a day short is not", () => {
    assert.equal(errorsFor({ ...valid, dateOfBirth: "2008-12-26" }).dateOfBirth, undefined);
    assert.match(errorsFor({ ...valid, dateOfBirth: "2008-12-27" }).dateOfBirth ?? "", /18 or older/);
    assert.match(errorsFor({ ...valid, dateOfBirth: "2027-01-01" }).dateOfBirth ?? "", /future/);
  });

  test("country: optional, a known code in any case", () => {
    const withCountry = validateSignUp({ ...valid, country: "in" }, { today: TODAY });
    assert.equal(withCountry.ok && withCountry.value.country, "IN");
    assert.match(errorsFor({ ...valid, country: "ZZ" }).country ?? "", /from the list/);
    assert.match(errorsFor({ ...valid, country: "India" }).country ?? "", /from the list/);
    const blank = validateSignUp({ ...valid, country: "  " }, { today: TODAY });
    assert.equal(blank.ok && blank.value.country, null);
  });

  test("region in India: one of the states or union territories, matched in any case", () => {
    const ok = validateSignUp({ ...valid, country: "IN", region: " kerala " }, { today: TODAY });
    assert.equal(ok.ok && ok.value.region, "Kerala");
    const ut = validateSignUp({ ...valid, country: "IN", region: "Ladakh" }, { today: TODAY });
    assert.equal(ut.ok && ut.value.region, "Ladakh");
    assert.match(errorsFor({ ...valid, country: "IN", region: "Kerela" }).region ?? "", /union territory from the list/);
    assert.match(errorsFor({ ...valid, country: "IN", region: "California" }).region ?? "", /from the list/);
  });

  test("region in the US: one of the states or DC", () => {
    const ok = validateSignUp({ ...valid, country: "US", region: "district of columbia" }, { today: TODAY });
    assert.equal(ok.ok && ok.value.region, "District of Columbia");
    assert.match(errorsFor({ ...valid, country: "US", region: "Ontario" }).region ?? "", /state from the list/);
  });

  test("region elsewhere: free text, tidied, at most 80 characters", () => {
    const ok = validateSignUp({ ...valid, country: "GB", region: "  Greater\u0000   London " }, { today: TODAY });
    assert.equal(ok.ok && ok.value.region, "Greater London");
    const canada = validateSignUp({ ...valid, country: "CA", region: "Ontario" }, { today: TODAY });
    assert.equal(canada.ok && canada.value.region, "Ontario");
    assert.match(errorsFor({ ...valid, country: "GB", region: "x".repeat(81) }).region ?? "", /under 80/);
    const noCountry = validateSignUp({ ...valid, region: "Somewhere" }, { today: TODAY });
    assert.equal(noCountry.ok && noCountry.value.region, "Somewhere");
  });

  test("designation: optional, a known id, or Other with 2 to 40 typed characters", () => {
    const creator = validateSignUp({ ...valid, designation: "creator", designationOther: "ignored" }, { today: TODAY });
    assert.equal(creator.ok && creator.value.designation, "creator");
    assert.equal(creator.ok && creator.value.designationOther, null);

    const other = validateSignUp({ ...valid, designation: "other", designationOther: "  Podcaster " }, { today: TODAY });
    assert.equal(other.ok && other.value.designation, "other");
    assert.equal(other.ok && other.value.designationOther, "Podcaster");

    assert.match(errorsFor({ ...valid, designation: "astronaut" }).designation ?? "", /from the list/);
    assert.match(errorsFor({ ...valid, designation: "other" }).designationOther ?? "", /2 to 40/);
    assert.match(errorsFor({ ...valid, designation: "other", designationOther: "x" }).designationOther ?? "", /2 to 40/);
    assert.match(errorsFor({ ...valid, designation: "other", designationOther: "x".repeat(41) }).designationOther ?? "", /2 to 40/);
    const none = validateSignUp({ ...valid, designation: "" }, { today: TODAY });
    assert.equal(none.ok && none.value.designation, null);
  });
});

describe("profile validation", () => {
  test("the same rules without email and password (e.g. completing a Google sign-up)", () => {
    const result = validateProfile({ name: "Ada", dateOfBirth: "1990-05-17", country: "US", region: "Texas", designation: "developer" }, { today: TODAY });
    assert.deepEqual(result.ok && result.value, {
      name: "Ada",
      dateOfBirth: "1990-05-17",
      country: "US",
      region: "Texas",
      designation: "developer",
      designationOther: null,
    });
    const missing = validateProfile({}, { today: TODAY });
    assert.deepEqual(missing.ok ? [] : Object.keys(missing.errors).sort(), ["dateOfBirth", "name"]);
  });
});
