/**
 * Password rules for email-and-password accounts, after NIST SP 800-63B:
 * a minimum and maximum length, no composition rules (no "one capital, one
 * symbol"), and a blocklist: very common passwords, simple patterns, and the
 * person's own email or name. Pure and browser-safe (no imports), so the
 * sign-up form shows the same messages the server enforces.
 *
 * The server adds one more check the browser can't: whether the password
 * appears in known data breaches (Have I Been Pwned, server/auth/password.ts).
 */

/**
 * The owner's choice: 8 to 64 characters. NIST SP 800-63B-4 asks for at least
 * 15 when a password is the only factor (8 alongside a second factor), and for
 * allowing at least 64. Sign-in doesn't apply these limits, so changing them
 * later never locks anyone out.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 64;

export type PasswordProblem = "missing" | "too_short" | "too_long" | "common" | "pattern" | "personal" | "breached";

export type PasswordCheck = { ok: true } | { ok: false; problem: PasswordProblem; message: string };

/** What the password must not be built from. Both optional: the reset-password form may not know the name. */
export interface PasswordContext {
  email?: string | null;
  name?: string | null;
}

export const PASSWORD_MESSAGES: Record<PasswordProblem, string> = {
  missing: "Enter a password.",
  too_short: `Use at least ${PASSWORD_MIN_LENGTH} characters. A few unrelated words make a good password.`,
  too_long: `Use at most ${PASSWORD_MAX_LENGTH} characters.`,
  common: "That password is too common. Try a few unrelated words instead.",
  pattern: "That password is a simple pattern, like 1234567890 or aaaaaaaaaa. Try a few unrelated words instead.",
  personal: "Don't use your email address or name in your password.",
  breached: "That password has appeared in a data breach, so attackers try it first. Choose a different one.",
};

/**
 * Unicode NFC, as NIST asks, so the same password typed on two keyboards
 * (a precomposed "é" or "e" plus an accent) hashes the same. Nothing is
 * trimmed or cut: spaces count, and the whole password is checked.
 */
export function normalizePassword(password: string): string {
  return password.normalize("NFC");
}

/** Length in characters (code points), not UTF-16 units, after normalization. */
export function passwordLength(password: string): number {
  return [...normalizePassword(password)].length;
}

/** Whole passwords (lower-cased) that are too common, and that the other checks below don't already catch. */
const COMMON_PASSWORDS = new Set([
  "1q2w3e4r5t",
  "1q2w3e4r5t6y",
  "1q2w3e4r5t6y7u",
  "q1w2e3r4t5",
  "q1w2e3r4t5y6",
  "1qaz2wsx3edc",
  "1qaz2wsx3edc4rfv",
  "zaq12wsx3edc",
  "zaq1zaq1zaq1",
  "zaq1xsw2cde3",
  "1qazxsw23edc",
  "qazwsxedcrfv",
  "qazwsxedc123",
  "1234qwerasdf",
  "qwer1234asdf",
  "1234abcd1234",
  "abcd1234abcd",
  "123456789a",
  "a123456789",
  "1234567890a",
  "123456789abc",
  "123123123123",
  "147258369147",
  "1478963250",
  "1236987450",
  "9638527410",
  "123654789a",
  "123qweasdzxc",
  "qweasdzxc123",
  "1029384756",
  "5201314520",
]);

/**
 * Words that make a password common however many digits or symbols are
 * added around them ("Password2024!", "india@12345"). Lower-case letters only;
 * compared after stripping digits and symbols from both ends and undoing
 * simple swaps (p@ssw0rd).
 */
const COMMON_WORDS = new Set([
  "password",
  "passwort",
  "passwd",
  "pass",
  "qwerty",
  "qwertz",
  "azerty",
  "abc",
  "abcd",
  "abcde",
  "admin",
  "administrator",
  "root",
  "login",
  "letmein",
  "welcome",
  "hello",
  "helloworld",
  "iloveyou",
  "iloveu",
  "loveyou",
  "lovely",
  "love",
  "secret",
  "changeme",
  "default",
  "test",
  "testing",
  "guest",
  "user",
  "master",
  "monkey",
  "dragon",
  "shadow",
  "sunshine",
  "princess",
  "football",
  "baseball",
  "cricket",
  "soccer",
  "superman",
  "batman",
  "starwars",
  "pokemon",
  "naruto",
  "freedom",
  "whatever",
  "trustno",
  "computer",
  "internet",
  "flower",
  "summer",
  "winter",
  "spring",
  "autumn",
  "india",
  "bharat",
  "mumbai",
  "delhi",
  "chennai",
  "bangalore",
  "bengaluru",
  "hyderabad",
  "kolkata",
  "kerala",
  "google",
  "facebook",
  "instagram",
  "youtube",
  "twitter",
  "whatsapp",
  "linkedin",
  "tiktok",
  "social",
  "socialmedia",
  "socialmediahandler",
  "mediahandler",
  "handler",
]);

const KEYBOARD_ROWS = ["`1234567890-=", "qwertyuiop[]\\", "asdfghjkl;'", "zxcvbnm,./"];

/** Leading and trailing digits, symbols and spaces: what people add around a word to pass old composition rules. */
const NON_LETTER_EDGES = /^[^\p{L}]+|[^\p{L}]+$/gu;

/** Common letter swaps. "1" stands for both "i" and "l", so both readings are tried. */
function unswapped(value: string): string[] {
  const swap = (one: string) =>
    value
      .replace(/[@4]/g, "a")
      .replace(/0/g, "o")
      .replace(/3/g, "e")
      .replace(/[$5]/g, "s")
      .replace(/7/g, "t")
      .replace(/!/g, "i")
      .replace(/1/g, one);
  return [swap("i"), swap("l")];
}

/** "Password2024!" -> "password"; "p@ss w0rd" -> "password". */
function coreWords(lower: string): string[] {
  const edgesStripped = lower.replace(NON_LETTER_EDGES, "");
  return unswapped(edgesStripped).map((v) => v.replace(/[^\p{L}]/gu, ""));
}

/** "aaaaaaaaaa", "abababababab", "abcabcabca", "12341234123": a short unit repeated. */
function isRepeatedUnit(chars: string[]): boolean {
  for (let unit = 1; unit <= 4 && unit < chars.length; unit++) {
    if (chars.every((c, i) => c === chars[i % unit])) return true;
  }
  return false;
}

/** "abcdefghij", "1234567890", "9876543210", "kjihgfedcba": each character one step from the last. */
function isSequence(chars: string[]): boolean {
  if (chars.length < 4) return false;
  const step = (a: string, b: string): number | null => {
    if (/\d/.test(a) && /\d/.test(b)) {
      const diff = (Number(b) - Number(a) + 10) % 10; // 9 -> 0 continues the run
      return diff === 1 ? 1 : diff === 9 ? -1 : null;
    }
    if (/[a-z]/.test(a) && /[a-z]/.test(b)) {
      const diff = b.charCodeAt(0) - a.charCodeAt(0);
      return diff === 1 || diff === -1 ? diff : null;
    }
    return null;
  };
  const first = step(chars[0], chars[1]);
  if (first === null) return false;
  for (let i = 2; i < chars.length; i++) {
    if (step(chars[i - 1], chars[i]) !== first) return false;
  }
  return true;
}

/** "qwertyuiop", "asdfghjkl;", "poiuytrewq": a run along one keyboard row. */
function isKeyboardRun(value: string): boolean {
  if ([...value].length < 6) return false;
  return KEYBOARD_ROWS.some((row) => row.includes(value) || [...row].reverse().join("").includes(value));
}

function isPattern(lower: string): boolean {
  const chars = [...lower];
  if (isRepeatedUnit(chars) || isSequence(chars) || isKeyboardRun(lower)) return true;
  // The same with digits or symbols tacked on: "qwertyuiop123", "abcdefgh!!".
  const core = lower.replace(NON_LETTER_EDGES, "");
  return core !== lower && (isKeyboardRun(core) || (core.length >= 6 && isSequence([...core])));
}

function isCommon(lower: string): boolean {
  if (COMMON_PASSWORDS.has(lower)) return true;
  return coreWords(lower).some((word) => COMMON_WORDS.has(word));
}

/** The email's local part in the forms people reuse: "jane.doe+news" -> "jane.doe", "janedoe". */
function emailParts(email: string): string[] {
  const local = email.trim().toLowerCase().split("@")[0]?.split("+")[0] ?? "";
  return [...new Set([local, local.replace(/[._-]/g, "")])].filter((part) => [...part].length >= 3);
}

/** The name with spaces removed, and each name part of three or more letters. */
function nameParts(name: string): string[] {
  const lower = name.normalize("NFC").toLowerCase().trim();
  const words = lower.split(/\s+/).filter((w) => [...w].length >= 3);
  return [...new Set([lower.replace(/\s+/g, ""), ...words])].filter((part) => [...part].length >= 3);
}

function isPersonal(lower: string, context: PasswordContext): boolean {
  const email = context.email?.trim().toLowerCase();
  if (email) {
    if (lower === email) return true;
    const squashed = lower.replace(/[^\p{L}\p{N}]/gu, "");
    if (emailParts(email).some((part) => lower.includes(part) || squashed.includes(part))) return true;
  }
  const name = context.name?.trim();
  if (name) {
    // Only the whole password (around its digits and symbols), not any substring: names are often parts of passphrases.
    const core = lower.replace(NON_LETTER_EDGES, "").replace(/\s+/g, "");
    if (nameParts(name).includes(core)) return true;
  }
  return false;
}

function fail(problem: PasswordProblem): PasswordCheck {
  return { ok: false, problem, message: PASSWORD_MESSAGES[problem] };
}

/**
 * The checks that need no network. Length first (so the message is about
 * what the person can fix first), then personal details, patterns and the
 * common-password list.
 */
export function checkPasswordPolicy(password: unknown, context: PasswordContext = {}): PasswordCheck {
  if (typeof password !== "string" || password === "") return fail("missing");
  const length = passwordLength(password);
  if (length < PASSWORD_MIN_LENGTH) return fail("too_short");
  if (length > PASSWORD_MAX_LENGTH) return fail("too_long");

  const lower = normalizePassword(password).toLowerCase();
  if (isPersonal(lower, context)) return fail("personal");
  if (isPattern(lower)) return fail("pattern");
  if (isCommon(lower)) return fail("common");
  return { ok: true };
}
