/**
 * Rate limits for password sign-in and for the emails sign-up and "forgot
 * password" send. The decisions are pure (here, unit-tested); the counters
 * live in MongoDB (server/repositories/auth-throttle.ts).
 *
 * - Counting: a sliding window approximated from two fixed windows (the
 *   previous window's count, weighted by how much of it still overlaps,
 *   plus the current one). Smooth enough that nobody gets a fresh burst at a
 *   window boundary, and only two small documents per key.
 * - Privacy: counters are keyed by an HMAC of the email or IP address with
 *   a server secret (AUTH_SECRET), so the collection holds no email or IP,
 *   and the keys can't be reversed by hashing a list of addresses without
 *   the secret.
 * - IPv6 addresses are counted per /64, the block one home or phone
 *   usually gets, so rotating addresses inside it doesn't reset the count.
 *
 * Pure (node:crypto and node:net only) so node:test can load it.
 */
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { normalizeEmail } from "../../lib/text.ts";

export interface ThrottleRule {
  /** Attempts allowed within any window-long stretch of time. */
  limit: number;
  windowMs: number;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export const THROTTLE_RULES = {
  /** Password sign-in attempts for one email address. A successful sign-in clears them. */
  "signin-email": { limit: 5, windowMs: 15 * MINUTE_MS },
  /** Password sign-in attempts from one IP address (IPv6: one /64). Successful ones are refunded. */
  "signin-ip": { limit: 30, windowMs: 15 * MINUTE_MS },
  /** Sign-up forms submitted from one IP address, counted before the password is hashed or checked against the breach list. */
  "signup-ip": { limit: 20, windowMs: 15 * MINUTE_MS },
  /** Emails to one address: confirm-your-email, reset-password and you-already-have-an-account, together. */
  "email-send": { limit: 3, windowMs: HOUR_MS },
  /** The same emails requested from one IP address, so one visitor can't spend the Resend quota. */
  "email-send-ip": { limit: 10, windowMs: HOUR_MS },
  /** Forms opened from an emailed link (confirm email, choose a new password) submitted from one IP address. */
  "token-ip": { limit: 20, windowMs: 15 * MINUTE_MS },
} as const satisfies Record<string, ThrottleRule>;

export type ThrottleKind = keyof typeof THROTTLE_RULES;

const EMAIL_KINDS: ReadonlySet<ThrottleKind> = new Set(["signin-email", "email-send"]);

/* ---------- Keys ---------- */

function expandIPv6(ip: string): number[] | null {
  let text = ip.toLowerCase();
  const embedded = /^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
  if (embedded) {
    const [a, b, c, d] = embedded[2].split(".").map(Number);
    text = `${embedded[1]}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  let groups = left;
  if (halves.length === 2) {
    const right = halves[1] ? halves[1].split(":") : [];
    const fill = 8 - left.length - right.length;
    if (fill < 1) return null;
    groups = [...left, ...Array<string>(fill).fill("0"), ...right];
  }
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map((g) => Number.parseInt(g, 16));
}

/**
 * The part of an IP address that identifies one client: the whole IPv4
 * address (also when written as ::ffff:a.b.c.d), or the /64 of an IPv6
 * address. Null for anything that isn't an IP address.
 */
export function ipSubject(raw: string): string | null {
  const ip = raw.trim().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  const version = isIP(ip);
  if (version === 4) return ip;
  if (version !== 6) return null;
  const groups = expandIPv6(ip);
  if (!groups) return null;
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
    return `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
  }
  return `${groups
    .slice(0, 4)
    .map((g) => g.toString(16))
    .join(":")}::/64`;
}

/**
 * The client's IP address from the request headers. On Vercel,
 * x-forwarded-for is set by the platform (a client can't forge it), and its
 * first entry is the client. Null when there's nothing usable: callers then
 * skip the per-IP limit (the per-email one still applies).
 */
export function clientIp(headers: { get(name: string): string | null }): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const candidate = forwarded || headers.get("x-real-ip")?.trim();
  return candidate && ipSubject(candidate) ? candidate : null;
}

/**
 * The counter key for an email address or IP address: HMAC-SHA256 with the
 * server secret, base64url. Emails are compared trimmed and lower-cased;
 * IPv6 addresses by /64. Null when the value isn't usable (empty email, not
 * an IP address).
 */
export function throttleKey(secret: string, kind: ThrottleKind, value: string): string | null {
  if (!secret) throw new Error("throttleKey needs a server secret");
  const subject = EMAIL_KINDS.has(kind) ? normalizeEmail(value) : ipSubject(value);
  if (!subject) return null;
  return createHmac("sha256", secret).update(`smh-throttle\n${kind}\n${subject}`, "utf8").digest("base64url");
}

/* ---------- Counting and deciding ---------- */

export function windowIndex(nowMs: number, windowMs: number): number {
  return Math.floor(nowMs / windowMs);
}

export function windowStartMs(index: number, windowMs: number): number {
  return index * windowMs;
}

/** Attempts in the current window and the one before it. */
export interface WindowCounts {
  current: number;
  previous: number;
}

/** The sliding-window estimate: the previous window weighted by how much of it the last windowMs still covers. */
export function slidingEstimate(counts: WindowCounts, nowMs: number, windowMs: number): number {
  const index = windowIndex(nowMs, windowMs);
  const elapsed = (nowMs - windowStartMs(index, windowMs)) / windowMs;
  return counts.previous * (1 - elapsed) + counts.current;
}

export interface ThrottleDecision {
  allowed: boolean;
  /** 0 when allowed; otherwise how long until one more attempt would be. */
  retryAfterMs: number;
}

/**
 * How long until one more attempt fits, if nothing else is counted
 * meanwhile: later in this window as the previous one fades, or in the next
 * window as this one does.
 */
function retryAfter(rule: ThrottleRule, counts: WindowCounts, nowMs: number): number {
  const { limit, windowMs } = rule;
  const index = windowIndex(nowMs, windowMs);
  const start = windowStartMs(index, windowMs);
  let at: number;
  if (counts.current + 1 <= limit && counts.previous > 0) {
    // previous * (1 - f) + current + 1 <= limit
    const f = 1 - (limit - counts.current - 1) / counts.previous;
    at = start + Math.max(0, f) * windowMs;
  } else {
    // Next window: current * (1 - g) + 1 <= limit
    const g = counts.current > 0 ? Math.max(0, 1 - (limit - 1) / counts.current) : 0;
    at = start + windowMs + g * windowMs;
  }
  return Math.max(1, Math.ceil(at - nowMs));
}

/**
 * Whether one more attempt is allowed, given the counts before it.
 * Allowed while the estimate including this attempt stays within the limit.
 */
export function decideThrottle(rule: ThrottleRule, countsBefore: WindowCounts, nowMs: number): ThrottleDecision {
  if (slidingEstimate(countsBefore, nowMs, rule.windowMs) + 1 <= rule.limit) return { allowed: true, retryAfterMs: 0 };
  return { allowed: false, retryAfterMs: retryAfter(rule, countsBefore, nowMs) };
}

/** "Try again in 7 minutes": whole minutes, rounded up, at least one. */
export function retryAfterMinutes(decision: ThrottleDecision): number {
  return Math.max(1, Math.ceil(decision.retryAfterMs / MINUTE_MS));
}
