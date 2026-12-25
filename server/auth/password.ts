/**
 * Password hashing and the server-side password checks.
 *
 * - Hashing: scrypt from node:crypto with OWASP's parameters (N = 2^17,
 *   r = 8, p = 1, about 128 MiB and a few hundred milliseconds per hash).
 *   The stored string carries its own parameters and salt
 *   (`scrypt$ln=17,r=8,p=1$<salt>$<hash>`, base64url), so the parameters can
 *   be raised later: needsRehash() says when to re-hash at the next sign-in.
 * - Verifying is constant-time, and an account with no password (or no
 *   account at all) still costs one scrypt run (dummyVerifyPassword), so the
 *   response time doesn't reveal which emails are registered.
 * - New passwords: the shared policy in lib/password-policy.ts, plus an
 *   optional Have I Been Pwned check that sends only the first 5 characters
 *   of the password's SHA-1 (k-anonymity) and lets the password through if
 *   the service can't be reached.
 *
 * Pure (no Next.js, MongoDB or server-only), like server/security/crypto.ts,
 * so node:test can load it. It needs node:crypto, so it never reaches a
 * browser bundle; the form uses lib/password-policy.ts directly.
 */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import {
  checkPasswordPolicy,
  normalizePassword,
  PASSWORD_MESSAGES,
  type PasswordCheck,
  type PasswordContext,
} from "../../lib/password-policy.ts";

export interface ScryptParams {
  /** log2 of N, the CPU and memory cost. */
  log2N: number;
  /** Block size. */
  r: number;
  /** Parallelization. */
  p: number;
}

/** OWASP Password Storage Cheat Sheet: N = 2^17 (128 MiB), r = 8, p = 1. */
export const DEFAULT_SCRYPT_PARAMS: Readonly<ScryptParams> = Object.freeze({ log2N: 17, r: 8, p: 1 });

const SALT_BYTES = 16;
const KEY_BYTES = 32;
const PREFIX = "scrypt";

/**
 * What a stored hash may ask for. A tampered or corrupted value outside
 * these bounds is rejected instead of making the server allocate gigabytes.
 */
const BOUNDS = {
  log2N: [10, 20],
  r: [1, 32],
  p: [1, 16],
  saltBytes: [16, 64],
  keyBytes: [16, 64],
} as const;

const BASE64URL = /^[A-Za-z0-9_-]+$/;

function within(value: number, [min, max]: readonly [number, number]): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

/**
 * Memory scrypt needs, with headroom. Node rejects a run that needs more than
 * `maxmem` (32 MiB by default, less than OWASP's 128 MiB), and OpenSSL counts
 * 128 * r * (N + p + 2) bytes, a little more than the 128 * N * r usually quoted.
 */
export function scryptMaxmem(params: ScryptParams): number {
  return 128 * params.r * (2 ** params.log2N + params.p + 2) + 1024 * 1024;
}

function derive(password: string, salt: Buffer, params: ScryptParams, keyBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      scrypt(
        Buffer.from(normalizePassword(password), "utf8"),
        salt,
        keyBytes,
        { N: 2 ** params.log2N, r: params.r, p: params.p, maxmem: scryptMaxmem(params) },
        (err, key) => (err ? reject(err) : resolve(key)),
      );
    } catch (err) {
      // Bad parameters throw synchronously.
      reject(err);
    }
  });
}

export interface ParsedPasswordHash {
  params: ScryptParams;
  salt: Buffer;
  hash: Buffer;
}

export function encodePasswordHash(parsed: ParsedPasswordHash): string {
  const { params, salt, hash } = parsed;
  return `${PREFIX}$ln=${params.log2N},r=${params.r},p=${params.p}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

/** Null for anything that isn't a well-formed hash within the bounds above. */
export function parsePasswordHash(stored: unknown): ParsedPasswordHash | null {
  if (typeof stored !== "string" || stored.length > 512) return null;
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== PREFIX) return null;
  const [, paramText, saltText, hashText] = parts;

  const match = /^ln=(\d{1,2}),r=(\d{1,2}),p=(\d{1,2})$/.exec(paramText);
  if (!match) return null;
  const params = { log2N: Number(match[1]), r: Number(match[2]), p: Number(match[3]) };
  if (!within(params.log2N, BOUNDS.log2N) || !within(params.r, BOUNDS.r) || !within(params.p, BOUNDS.p)) return null;

  if (!BASE64URL.test(saltText) || !BASE64URL.test(hashText)) return null;
  const salt = Buffer.from(saltText, "base64url");
  const hash = Buffer.from(hashText, "base64url");
  if (!within(salt.length, BOUNDS.saltBytes) || !within(hash.length, BOUNDS.keyBytes)) return null;
  // Reject non-canonical encodings (extra bits), so one hash has exactly one spelling.
  if (salt.toString("base64url") !== saltText || hash.toString("base64url") !== hashText) return null;

  return { params, salt, hash };
}

export interface HashOptions {
  /** Defaults to DEFAULT_SCRYPT_PARAMS. Tests pass a small log2N to stay fast. */
  params?: ScryptParams;
}

export async function hashPassword(password: string, options: HashOptions = {}): Promise<string> {
  const params = options.params ?? DEFAULT_SCRYPT_PARAMS;
  if (!within(params.log2N, BOUNDS.log2N) || !within(params.r, BOUNDS.r) || !within(params.p, BOUNDS.p)) {
    throw new Error("scrypt parameters are out of range");
  }
  const salt = randomBytes(SALT_BYTES);
  const hash = await derive(password, salt, params, KEY_BYTES);
  return encodePasswordHash({ params, salt, hash });
}

/**
 * Runs scrypt once with the default parameters and a random salt, and
 * returns false. Call it when there's no password to check (no such user, a
 * Google-only account), so that answer takes as long as a wrong password.
 */
export async function dummyVerifyPassword(password: string): Promise<false> {
  await derive(password, randomBytes(SALT_BYTES), DEFAULT_SCRYPT_PARAMS, KEY_BYTES);
  return false;
}

/**
 * True when the password matches the stored hash. A missing or malformed
 * hash costs a dummy run and answers false, so callers can pass whatever
 * the user record holds.
 */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const parsed = parsePasswordHash(stored);
  if (!parsed) return dummyVerifyPassword(password);
  const candidate = await derive(password, parsed.salt, parsed.params, parsed.hash.length);
  return candidate.length === parsed.hash.length && timingSafeEqual(candidate, parsed.hash);
}

/**
 * True when the stored hash should be replaced at the next successful
 * sign-in: different parameters, salt or key size than today's, or not a
 * hash this module understands.
 */
export function needsRehash(stored: string | null | undefined, params: ScryptParams = DEFAULT_SCRYPT_PARAMS): boolean {
  const parsed = parsePasswordHash(stored);
  if (!parsed) return true;
  return (
    parsed.params.log2N !== params.log2N ||
    parsed.params.r !== params.r ||
    parsed.params.p !== params.p ||
    parsed.salt.length !== SALT_BYTES ||
    parsed.hash.length !== KEY_BYTES
  );
}

/* ---------- Have I Been Pwned (Pwned Passwords range API) ---------- */

export const PWNED_RANGE_URL = "https://api.pwnedpasswords.com/range/";
const PWNED_TIMEOUT_MS = 3_000;

/** fetch, or a stand-in for tests. */
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** The SHA-1 of the password, upper-case hex, split into the 5 characters sent and the 35 kept. */
export function pwnedRangeQuery(password: string): { prefix: string; suffix: string } {
  const sha1 = createHash("sha1").update(normalizePassword(password), "utf8").digest("hex").toUpperCase();
  return { prefix: sha1.slice(0, 5), suffix: sha1.slice(5) };
}

/**
 * How often the suffix appears in a range response ("SUFFIX:COUNT" lines).
 * Padding lines (Add-Padding: true) have a count of 0, so they never match.
 */
export function countInPwnedRange(body: string, suffix: string): number {
  const wanted = suffix.toUpperCase();
  for (const line of body.split(/\r?\n/)) {
    const [lineSuffix, countText] = line.trim().split(":");
    if (lineSuffix?.toUpperCase() !== wanted) continue;
    const count = Number.parseInt(countText ?? "", 10);
    return Number.isFinite(count) && count > 0 ? count : 0;
  }
  return 0;
}

export interface PwnedOptions {
  fetch?: FetchLike;
  timeoutMs?: number;
}

/**
 * How many times the password appears in known breaches. Null when the
 * service couldn't answer (timeout, network, non-200): the check fails open,
 * so an outage never blocks sign-up. Only the 5-character prefix leaves the
 * server, and padding hides how many suffixes came back.
 */
export async function pwnedPasswordCount(password: string, options: PwnedOptions = {}): Promise<number | null> {
  const { prefix, suffix } = pwnedRangeQuery(password);
  const doFetch: FetchLike = options.fetch ?? ((url, init) => fetch(url, init));
  try {
    const res = await doFetch(`${PWNED_RANGE_URL}${prefix}`, {
      method: "GET",
      headers: { "Add-Padding": "true", "User-Agent": "social-media-handler" },
      signal: AbortSignal.timeout(options.timeoutMs ?? PWNED_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return countInPwnedRange(await res.text(), suffix);
  } catch {
    return null;
  }
}

export interface NewPasswordOptions extends PwnedOptions {
  /** Ask Have I Been Pwned too (default true). */
  pwnedCheck?: boolean;
}

/**
 * Every check for a password someone is choosing (sign-up, reset, change):
 * the shared policy first, then the breach list.
 */
export async function checkNewPassword(
  password: unknown,
  context: PasswordContext = {},
  options: NewPasswordOptions = {},
): Promise<PasswordCheck> {
  const local = checkPasswordPolicy(password, context);
  if (!local.ok || options.pwnedCheck === false) return local;
  const count = await pwnedPasswordCount(password as string, options);
  return count !== null && count > 0 ? { ok: false, problem: "breached", message: PASSWORD_MESSAGES.breached } : local;
}
