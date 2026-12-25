/**
 * Sign-up and profile fields: the choices the form offers and the rules the
 * server enforces. Pure and browser-safe (relative .ts imports only, no
 * zod), so the sign-up form and the server action share the same lists and
 * the same messages.
 *
 * - Name, email, password and date of birth are required; people must be
 *   18 or older (India's DPDP Act needs a parent's consent below that).
 * - Country, state/region and designation are optional.
 */
import { checkPasswordPolicy } from "./password-policy.ts";
import { normalizeEmail, normalizeText } from "./text.ts";

export const MIN_AGE = 18;
export const NAME_MAX = 80;
export const EMAIL_MAX = 254;
export const REGION_MAX = 80;
export const DESIGNATION_OTHER_MIN = 2;
export const DESIGNATION_OTHER_MAX = 40;
export const EARLIEST_BIRTH_YEAR = 1900;

/* ---------- Designation ---------- */

/** What people do. The ids are stored: never rename one, only add new ones. */
export const DESIGNATIONS = [
  { id: "creator", label: "Content creator / Influencer" },
  { id: "developer", label: "Developer / Techie" },
  { id: "social-media-manager", label: "Social media manager" },
  { id: "marketing", label: "Marketing professional" },
  { id: "agency-owner", label: "Agency owner" },
  { id: "small-business", label: "Small business owner" },
  { id: "brand-team", label: "Brand / company team" },
  { id: "photo-video", label: "Photographer / Videographer" },
  { id: "freelancer", label: "Freelancer" },
  { id: "student", label: "Student" },
  { id: "other", label: "Other" },
] as const;

export type DesignationId = (typeof DESIGNATIONS)[number]["id"];

const DESIGNATION_IDS: ReadonlySet<string> = new Set(DESIGNATIONS.map((d) => d.id));

export function isDesignationId(value: unknown): value is DesignationId {
  return typeof value === "string" && DESIGNATION_IDS.has(value);
}

/** The label to show: the typed one for "other". */
export function designationLabel(id: DesignationId | null, other?: string | null): string | null {
  if (!id) return null;
  if (id === "other") return other?.trim() || "Other";
  return DESIGNATIONS.find((d) => d.id === id)?.label ?? null;
}

/* ---------- Country ---------- */

/** Every officially assigned ISO 3166-1 alpha-2 code. */
const COUNTRY_CODES = [
  "AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AS", "AT", "AU", "AW", "AX", "AZ",
  "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL", "BM", "BN", "BO", "BQ", "BR", "BS", "BT", "BV", "BW", "BY", "BZ",
  "CA", "CC", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN", "CO", "CR", "CU", "CV", "CW", "CX", "CY", "CZ",
  "DE", "DJ", "DK", "DM", "DO", "DZ",
  "EC", "EE", "EG", "EH", "ER", "ES", "ET",
  "FI", "FJ", "FK", "FM", "FO", "FR",
  "GA", "GB", "GD", "GE", "GF", "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY",
  "HK", "HM", "HN", "HR", "HT", "HU",
  "ID", "IE", "IL", "IM", "IN", "IO", "IQ", "IR", "IS", "IT",
  "JE", "JM", "JO", "JP",
  "KE", "KG", "KH", "KI", "KM", "KN", "KP", "KR", "KW", "KY", "KZ",
  "LA", "LB", "LC", "LI", "LK", "LR", "LS", "LT", "LU", "LV", "LY",
  "MA", "MC", "MD", "ME", "MF", "MG", "MH", "MK", "ML", "MM", "MN", "MO", "MP", "MQ", "MR", "MS", "MT", "MU", "MV", "MW", "MX", "MY", "MZ",
  "NA", "NC", "NE", "NF", "NG", "NI", "NL", "NO", "NP", "NR", "NU", "NZ",
  "OM",
  "PA", "PE", "PF", "PG", "PH", "PK", "PL", "PM", "PN", "PR", "PS", "PT", "PW", "PY",
  "QA",
  "RE", "RO", "RS", "RU", "RW",
  "SA", "SB", "SC", "SD", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS", "ST", "SV", "SX", "SY", "SZ",
  "TC", "TD", "TF", "TG", "TH", "TJ", "TK", "TL", "TM", "TN", "TO", "TR", "TT", "TV", "TW", "TZ",
  "UA", "UG", "UM", "US", "UY", "UZ",
  "VA", "VC", "VE", "VG", "VI", "VN", "VU",
  "WF", "WS",
  "YE", "YT",
  "ZA", "ZM", "ZW",
] as const;

export interface Country {
  /** ISO 3166-1 alpha-2, upper-case: what's stored. */
  code: string;
  /** English name, for display only. */
  name: string;
}

/**
 * English names from Intl.DisplayNames. They can differ slightly between
 * runtimes (ICU versions), so a client component should get this list as a
 * prop from the server rather than build its own, or hydration may disagree.
 */
function buildCountries(): Country[] {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(["en"], { type: "region", fallback: "code" });
  } catch {
    names = null;
  }
  return COUNTRY_CODES.map((code) => ({ code, name: names?.of(code) ?? code })).sort((a, b) =>
    a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
  );
}

/** Every country, sorted by English name. */
export const COUNTRIES: readonly Country[] = Object.freeze(buildCountries());

const COUNTRY_BY_CODE: ReadonlyMap<string, Country> = new Map(COUNTRIES.map((c) => [c.code, c]));

/** Shown first in the country list, above the full alphabetical list. */
export const FEATURED_COUNTRY_CODES = ["IN", "US"] as const;
export const FEATURED_COUNTRIES: readonly Country[] = Object.freeze(
  FEATURED_COUNTRY_CODES.map((code) => COUNTRY_BY_CODE.get(code) as Country),
);

export function isCountryCode(value: unknown): value is string {
  return typeof value === "string" && COUNTRY_BY_CODE.has(value);
}

export function countryName(code: string | null | undefined): string | null {
  return (code && COUNTRY_BY_CODE.get(code)?.name) || null;
}

/* ---------- State / region ---------- */

/** India's 28 states and 8 union territories. */
export const INDIAN_STATES = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
] as const;

/** The 50 states and the District of Columbia. */
export const US_STATES = [
  "Alabama",
  "Alaska",
  "Arizona",
  "Arkansas",
  "California",
  "Colorado",
  "Connecticut",
  "Delaware",
  "District of Columbia",
  "Florida",
  "Georgia",
  "Hawaii",
  "Idaho",
  "Illinois",
  "Indiana",
  "Iowa",
  "Kansas",
  "Kentucky",
  "Louisiana",
  "Maine",
  "Maryland",
  "Massachusetts",
  "Michigan",
  "Minnesota",
  "Mississippi",
  "Missouri",
  "Montana",
  "Nebraska",
  "Nevada",
  "New Hampshire",
  "New Jersey",
  "New Mexico",
  "New York",
  "North Carolina",
  "North Dakota",
  "Ohio",
  "Oklahoma",
  "Oregon",
  "Pennsylvania",
  "Rhode Island",
  "South Carolina",
  "South Dakota",
  "Tennessee",
  "Texas",
  "Utah",
  "Vermont",
  "Virginia",
  "Washington",
  "West Virginia",
  "Wisconsin",
  "Wyoming",
] as const;

const REGION_LISTS: Readonly<Record<string, readonly string[]>> = { IN: INDIAN_STATES, US: US_STATES };

/** The dropdown for a country that has one; null means "type it" (or no country chosen). */
export function regionsFor(country: string | null | undefined): readonly string[] | null {
  return (country && REGION_LISTS[country]) || null;
}

/** What to call the region field for a country. */
export function regionLabel(country: string | null | undefined): string {
  if (country === "IN") return "State or union territory";
  if (country === "US") return "State";
  return "State or region";
}

/* ---------- Dates and age ---------- */

export interface CalendarDate {
  year: number;
  /** 1 to 12. */
  month: number;
  day: number;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
}

export function compareDates(a: CalendarDate, b: CalendarDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

export function formatCalendarDate(date: CalendarDate): string {
  const pad = (n: number, width: number) => String(n).padStart(width, "0");
  return `${pad(date.year, 4)}-${pad(date.month, 2)}-${pad(date.day, 2)}`;
}

/** A real date written YYYY-MM-DD (what <input type="date"> sends), or null. */
export function parseCalendarDate(value: unknown): CalendarDate | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  if (date.month < 1 || date.month > 12 || date.day < 1 || date.day > daysInMonth(date.year, date.month)) return null;
  return date;
}

/** The calendar date at this instant in a time zone (UTC by default). */
export function calendarDateIn(instant: Date, timeZone = "UTC"): CalendarDate {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(instant);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

/**
 * Age in whole years on a day. A birthday counts from its own date, so
 * someone born on 29 February turns a year older on 1 March in years
 * without one (the later of the two readings, the safe one for an age gate).
 */
export function ageOn(dob: CalendarDate, today: CalendarDate): number {
  const hadBirthday = today.month > dob.month || (today.month === dob.month && today.day >= dob.day);
  return today.year - dob.year - (hadBirthday ? 0 : 1);
}

export function isAdult(dob: CalendarDate, today: CalendarDate): boolean {
  return ageOn(dob, today) >= MIN_AGE;
}

/**
 * The latest date of birth that is `age` or older on `today`: the same day
 * `age` years back, or the last day of that month when it has no such day
 * (today 29 February → 28 February). The date input's `max`.
 */
export function latestBirthDateFor(today: CalendarDate, age = MIN_AGE): string {
  const year = today.year - age;
  return formatCalendarDate({ year, month: today.month, day: Math.min(today.day, daysInMonth(year, today.month)) });
}

export type DateOfBirthResult = { ok: true; date: CalendarDate; value: string } | { ok: false; error: string };

export const DOB_MESSAGES = {
  missing: "Enter your date of birth.",
  invalid: "Enter a real date of birth.",
  future: "Your date of birth can't be in the future.",
  tooEarly: `Enter a date of birth after ${EARLIEST_BIRTH_YEAR}.`,
  underage: `You need to be ${MIN_AGE} or older to use Social Media Handler.`,
} as const;

/** Parses and checks a date of birth: a real date, not in the future, not before 1900, and 18 or older today. */
export function parseDateOfBirth(value: unknown, today: CalendarDate): DateOfBirthResult {
  if (typeof value !== "string" || value.trim() === "") return { ok: false, error: DOB_MESSAGES.missing };
  const date = parseCalendarDate(value);
  if (!date) return { ok: false, error: DOB_MESSAGES.invalid };
  if (date.year < EARLIEST_BIRTH_YEAR) return { ok: false, error: DOB_MESSAGES.tooEarly };
  if (compareDates(date, today) > 0) return { ok: false, error: DOB_MESSAGES.future };
  if (!isAdult(date, today)) return { ok: false, error: DOB_MESSAGES.underage };
  return { ok: true, date, value: formatCalendarDate(date) };
}

/* ---------- Email ---------- */

const LOCAL_PART = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const DOMAIN_LABEL = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)$/;

/**
 * A plain address like name@example.com (already normalized: trimmed,
 * lower-case). ASCII only: no quoted local parts, IP literals or
 * internationalized addresses, which some mail services can't deliver to.
 */
export function isEmailAddress(email: string): boolean {
  if (email.length > EMAIL_MAX) return false;
  const at = email.lastIndexOf("@");
  if (at < 1) return false;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64 || !LOCAL_PART.test(local)) return false;
  const labels = domain.split(".");
  if (labels.length < 2 || labels.some((label) => !DOMAIN_LABEL.test(label))) return false;
  const tld = labels[labels.length - 1];
  return /^[a-z]{2,63}$/.test(tld) || /^xn--[a-z0-9-]{1,59}$/.test(tld);
}

/* ---------- Validation ---------- */

export type ProfileField = "name" | "dateOfBirth" | "country" | "region" | "designation" | "designationOther";
export type SignUpField = ProfileField | "email" | "password";

/** Form values as they arrive (FormData entries or JSON): anything that isn't a string counts as empty. */
export type ProfileInput = Partial<Record<ProfileField, unknown>>;
export type SignUpInput = Partial<Record<SignUpField, unknown>>;

export interface ProfileData {
  name: string;
  /** YYYY-MM-DD. */
  dateOfBirth: string;
  country: string | null;
  region: string | null;
  designation: DesignationId | null;
  /** Only with designation "other". */
  designationOther: string | null;
}

export interface SignUpData extends ProfileData {
  /** Trimmed and lower-cased. This is the username. */
  email: string;
  /** As typed: hashing normalizes it. */
  password: string;
}

export type FieldErrors<F extends string> = Partial<Record<F, string>>;

export type Validation<T, F extends string> = { ok: true; value: T } | { ok: false; errors: FieldErrors<F> };

export interface ValidateOptions {
  /** "Today" for the age check. Defaults to today's date in UTC. */
  today?: CalendarDate;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function length(value: string): number {
  return [...value].length;
}

function validateProfileFields(
  input: ProfileInput,
  today: CalendarDate | null,
  errors: FieldErrors<ProfileField>,
): ProfileData {
  const name = normalizeText(text(input.name));
  if (name === "") errors.name = "Enter your name.";
  else if (length(name) > NAME_MAX) errors.name = `Keep your name under ${NAME_MAX} characters.`;

  // today null: the date of birth isn't part of this form (Settings can't change it).
  const dob = today ? parseDateOfBirth(input.dateOfBirth, today) : null;
  if (dob && !dob.ok) errors.dateOfBirth = dob.error;

  const countryText = text(input.country).trim().toUpperCase();
  let country: string | null = null;
  if (countryText !== "") {
    if (isCountryCode(countryText)) country = countryText;
    else errors.country = "Choose a country from the list.";
  }

  const regionText = normalizeText(text(input.region));
  let region: string | null = null;
  if (regionText !== "") {
    const list = regionsFor(country);
    if (list) {
      const match = list.find((r) => r.toLowerCase() === regionText.toLowerCase());
      if (match) region = match;
      else errors.region = `Choose a ${regionLabel(country).toLowerCase()} from the list.`;
    } else if (length(regionText) > REGION_MAX) {
      errors.region = `Keep the state or region under ${REGION_MAX} characters.`;
    } else if (!errors.country) {
      region = regionText;
    }
  }

  const designationText = text(input.designation).trim();
  let designation: DesignationId | null = null;
  let designationOther: string | null = null;
  if (designationText !== "") {
    if (isDesignationId(designationText)) designation = designationText;
    else errors.designation = "Choose what you do from the list.";
  }
  if (designation === "other") {
    const other = normalizeText(text(input.designationOther));
    if (length(other) < DESIGNATION_OTHER_MIN || length(other) > DESIGNATION_OTHER_MAX) {
      errors.designationOther = `Tell us what you do in ${DESIGNATION_OTHER_MIN} to ${DESIGNATION_OTHER_MAX} characters.`;
    } else {
      designationOther = other;
    }
  }

  return { name, dateOfBirth: dob?.ok ? dob.value : "", country, region, designation, designationOther };
}

/** Name, date of birth and the optional fields: for completing or editing a profile (Google sign-ups too). */
export function validateProfile(input: ProfileInput, options: ValidateOptions = {}): Validation<ProfileData, ProfileField> {
  const errors: FieldErrors<ProfileField> = {};
  const value = validateProfileFields(input, options.today ?? calendarDateIn(new Date()), errors);
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value };
}

export type ProfileDetailsField = Exclude<ProfileField, "dateOfBirth">;
export type ProfileDetails = Omit<ProfileData, "dateOfBirth">;

/** Name and the optional details, without the date of birth: for editing a profile in Settings. */
export function validateProfileDetails(input: ProfileInput): Validation<ProfileDetails, ProfileDetailsField> {
  const errors: FieldErrors<ProfileField> = {};
  const { dateOfBirth: _dob, ...value } = validateProfileFields(input, null, errors);
  void _dob;
  return Object.keys(errors).length > 0 ? { ok: false, errors: errors as FieldErrors<ProfileDetailsField> } : { ok: true, value };
}

/** Everything the sign-up form sends. Returns every field's problem at once. */
export function validateSignUp(input: SignUpInput, options: ValidateOptions = {}): Validation<SignUpData, SignUpField> {
  const errors: FieldErrors<SignUpField> = {};
  const profile = validateProfileFields(input, options.today ?? calendarDateIn(new Date()), errors);

  const email = normalizeEmail(text(input.email));
  if (email === "") errors.email = "Enter your email address.";
  else if (email.length > EMAIL_MAX) errors.email = "That email address is too long.";
  else if (!isEmailAddress(email)) errors.email = "Enter an email address like name@example.com.";

  const password = text(input.password);
  const policy = checkPasswordPolicy(password, { email, name: profile.name });
  if (!policy.ok) errors.password = policy.message;

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value: { ...profile, email, password } };
}
