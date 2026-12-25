import "server-only";
import { headers } from "next/headers";
import { config } from "../env";
import { clearThrottle, hitThrottle, refundThrottle } from "../repositories/auth-throttle";
import { clientIp, retryAfterMinutes, THROTTLE_RULES, throttleKey, type ThrottleDecision, type ThrottleKind } from "./throttle";

/**
 * The request side of server/auth/throttle.ts: which client is asking, and
 * counting its attempts. Counters are keyed by an HMAC of the email or IP
 * address with AUTH_SECRET, so nothing personal is stored.
 */

const ALLOWED: ThrottleDecision = Object.freeze({ allowed: true, retryAfterMs: 0 });

/** The caller's IP address, or null when the platform gives none (the per-IP limit is then skipped). */
export async function requestIp(): Promise<string | null> {
  return clientIp(await headers());
}

function keyFor(kind: ThrottleKind, value: string | null): string | null {
  if (!value) return null;
  const secret = config().authSecret;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return throttleKey(secret, kind, value);
}

/**
 * Counts one attempt and says whether it's allowed. A value with no usable
 * key (no IP address) is allowed without counting. Fails closed: if MongoDB
 * can't be reached, this throws and the action answers with an error.
 */
export async function throttleAttempt(kind: ThrottleKind, value: string | null): Promise<ThrottleDecision> {
  const key = keyFor(kind, value);
  return key ? hitThrottle(key, THROTTLE_RULES[kind]) : ALLOWED;
}

/** Forgets every attempt for this value (an email address, after a successful sign-in). */
export async function clearThrottleFor(kind: ThrottleKind, value: string | null): Promise<void> {
  const key = keyFor(kind, value);
  if (key) await clearThrottle(key);
}

/** Takes one attempt back (a successful sign-in from a shared IP address shouldn't count against it). */
export async function refundThrottleFor(kind: ThrottleKind, value: string | null): Promise<void> {
  const key = keyFor(kind, value);
  if (key) await refundThrottle(key, THROTTLE_RULES[kind]);
}

/** "in 1 minute", "in 7 minutes". */
export function retryAfterText(decision: ThrottleDecision): string {
  const minutes = retryAfterMinutes(decision);
  return minutes === 1 ? "in 1 minute" : `in ${minutes} minutes`;
}
