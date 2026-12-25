import "server-only";
import { defineCollection } from "../db/client";
import {
  decideThrottle,
  windowIndex,
  windowStartMs,
  type ThrottleDecision,
  type ThrottleRule,
  type WindowCounts,
} from "../auth/throttle";

/**
 * Attempt counters for sign-in and auth emails: one small document per key
 * per fixed window, read two at a time for the sliding estimate
 * (server/auth/throttle.ts). The key is an HMAC of the email or IP address
 * (throttleKey), so this collection holds no personal data. Each document
 * expires (TTL index) once it can no longer count as the previous window.
 */
interface ThrottleDoc {
  /** `${key}:${window}` */
  _id: string;
  key: string;
  window: number;
  count: number;
  expiresAt: Date;
}

const throttleCounters = defineCollection<ThrottleDoc>("auth_throttle", [
  { key: { expiresAt: 1 }, name: "ttl", expireAfterSeconds: 0 },
  { key: { key: 1 }, name: "key" },
]);

function docId(key: string, window: number): string {
  return `${key}:${window}`;
}

async function readCounts(key: string, window: number): Promise<WindowCounts> {
  const docs = await (await throttleCounters())
    .find({ _id: { $in: [docId(key, window), docId(key, window - 1)] } }, { projection: { window: 1, count: 1 } })
    .toArray();
  const countOf = (w: number) => Math.max(0, docs.find((d) => d.window === w)?.count ?? 0);
  return { current: countOf(window), previous: countOf(window - 1) };
}

/** Whether one more attempt would be allowed now, without counting one. */
export async function peekThrottle(key: string, rule: ThrottleRule, now: Date = new Date()): Promise<ThrottleDecision> {
  const nowMs = now.getTime();
  return decideThrottle(rule, await readCounts(key, windowIndex(nowMs, rule.windowMs)), nowMs);
}

/**
 * Counts one attempt and says whether it's allowed. The increment comes
 * first (atomic), so parallel requests can't all slip under the limit; a
 * refused attempt is taken back off, so hammering while blocked doesn't
 * extend the block.
 */
export async function hitThrottle(key: string, rule: ThrottleRule, now: Date = new Date()): Promise<ThrottleDecision> {
  const nowMs = now.getTime();
  const window = windowIndex(nowMs, rule.windowMs);
  const id = docId(key, window);
  const col = await throttleCounters();
  const expiresAt = new Date(windowStartMs(window + 2, rule.windowMs));

  let doc: ThrottleDoc | null;
  try {
    doc = await col.findOneAndUpdate(
      { _id: id },
      { $inc: { count: 1 }, $setOnInsert: { key, window, expiresAt } },
      { upsert: true, returnDocument: "after" },
    );
  } catch (err) {
    // Two first attempts in the same window raced to insert the document.
    if ((err as { code?: number }).code !== 11000) throw err;
    doc = await col.findOneAndUpdate({ _id: id }, { $inc: { count: 1 } }, { returnDocument: "after" });
  }

  const previous = await col.findOne({ _id: docId(key, window - 1) }, { projection: { count: 1 } });
  const decision = decideThrottle(
    rule,
    { current: Math.max(0, (doc?.count ?? 1) - 1), previous: Math.max(0, previous?.count ?? 0) },
    nowMs,
  );
  if (!decision.allowed) await col.updateOne({ _id: id, count: { $gt: 0 } }, { $inc: { count: -1 } });
  return decision;
}

/** Takes one attempt back (a successful sign-in from a shared IP address shouldn't count against it). */
export async function refundThrottle(key: string, rule: ThrottleRule, now: Date = new Date()): Promise<void> {
  const window = windowIndex(now.getTime(), rule.windowMs);
  await (await throttleCounters()).updateOne({ _id: docId(key, window), count: { $gt: 0 } }, { $inc: { count: -1 } });
}

/** Forgets every count for a key (after a successful sign-in, for that email). */
export async function clearThrottle(key: string): Promise<void> {
  await (await throttleCounters()).deleteMany({ key });
}
