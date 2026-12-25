import "server-only";
import { createHash } from "node:crypto";
import type { Collection, Document, ObjectId } from "mongodb";
import { getDb } from "../db/client";
import { config } from "../env";
import type { PlanId } from "../../lib/pricing";
import {
  RATE_LIMIT,
  echoValues,
  isHoneypotHit,
  isRateLimited,
  rateLimitWindowStart,
  validateSignup,
  type AccountRange,
  type SignupFieldErrors,
  type SignupInput,
  type SignupRaw,
  type SignupValues,
} from "../../lib/waitlist-schema";

/**
 * The early-access list. A sign-up never grants access to the workspace: the
 * app is single-owner, and this is only a list of people to email when
 * accounts open.
 *
 * Saved only when MONGODB_URI is set. Otherwise every valid sign-up answers
 * `{ ok: true, demo: true }` and nothing is stored.
 */

export interface WaitlistDoc extends Document {
  _id?: ObjectId;
  /** Lower-cased; unique. */
  email: string;
  name: string;
  company: string | null;
  accounts: AccountRange;
  plan: PlanId;
  source: "signup";
  /** How many times this address was submitted (the latest details win). */
  submissions: number;
  createdAt: Date;
  updatedAt: Date;
}

/** One sign-up attempt, for rate limiting. Deleted by a TTL index after an hour. */
interface AttemptDoc extends Document {
  ipHash: string;
  at: Date;
}

export function waitlistEnabled(): boolean {
  return Boolean(config().mongoUri);
}

const globalForWaitlist = globalThis as unknown as { _smhWaitlistIndexes?: Promise<void> };

async function collections(): Promise<{ list: Collection<WaitlistDoc>; attempts: Collection<AttemptDoc> }> {
  const db = await getDb();
  const list = db.collection<WaitlistDoc>("waitlist");
  const attempts = db.collection<AttemptDoc>("waitlist_attempts");
  if (!globalForWaitlist._smhWaitlistIndexes) {
    globalForWaitlist._smhWaitlistIndexes = Promise.all([
      list.createIndex({ email: 1 }, { unique: true }),
      list.createIndex({ createdAt: -1 }),
      attempts.createIndex({ at: 1 }, { expireAfterSeconds: RATE_LIMIT.windowMs / 1000 }),
      attempts.createIndex({ ipHash: 1, at: -1 }),
    ])
      .then(() => undefined)
      .catch((err) => {
        globalForWaitlist._smhWaitlistIndexes = undefined;
        console.error("[waitlist] index setup failed:", errorSummary(err));
      });
  }
  await globalForWaitlist._smhWaitlistIndexes;
  return { list, attempts };
}

/**
 * SHA-256 of the IP address, salted with AUTH_SECRET when it's set so the
 * hash can't be reversed by hashing every IPv4 address. The raw IP is never
 * stored.
 */
function hashIp(ip: string): string {
  const salt = config().authSecret ?? "social-media-handler:waitlist";
  return createHash("sha256").update(`${salt}\u0000${ip}`).digest("hex");
}

/** Error name and code only: Mongo's messages can include the email address. */
function errorSummary(err: unknown): string {
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    return code === undefined ? err.name : `${err.name} (code ${String(code)})`;
  }
  return "unknown error";
}

function isDuplicateKey(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === 11000;
}

async function upsertSignup(list: Collection<WaitlistDoc>, data: SignupInput, now: Date): Promise<void> {
  const update = {
    $set: { name: data.name, company: data.company, accounts: data.accounts, plan: data.plan, updatedAt: now },
    $setOnInsert: { source: "signup" as const, createdAt: now },
    $inc: { submissions: 1 },
  };
  try {
    await list.updateOne({ email: data.email }, update, { upsert: true });
  } catch (err) {
    // Two submissions of a new address at once: one inserted, so update that one.
    if (!isDuplicateKey(err)) throw err;
    await list.updateOne({ email: data.email }, update);
  }
}

export type JoinResult =
  | { ok: true; demo: boolean }
  | { ok: false; reason: "invalid"; fieldErrors: SignupFieldErrors; values: SignupValues }
  | { ok: false; reason: "rate_limited" | "unavailable"; values: SignupValues };

/**
 * Adds someone to the list, or updates their details if the address is
 * already on it. The answer is the same either way, so nobody can use the
 * form to find out who signed up.
 */
export async function joinWaitlist(raw: SignupRaw, ip: string | null, now: Date = new Date()): Promise<JoinResult> {
  if (isHoneypotHit(raw)) return { ok: true, demo: !waitlistEnabled() };

  const parsed = validateSignup(raw);
  if (!parsed.ok) return { ok: false, reason: "invalid", fieldErrors: parsed.fieldErrors, values: parsed.values };
  if (!waitlistEnabled()) return { ok: true, demo: true };

  try {
    const { list, attempts } = await collections();
    // Without an IP (not behind Vercel or a proxy that sets one) there's nothing to key the limit on.
    if (ip) {
      const ipHash = hashIp(ip);
      const recent = await attempts.countDocuments({ ipHash, at: { $gt: rateLimitWindowStart(now) } });
      if (isRateLimited(recent)) return { ok: false, reason: "rate_limited", values: echoValues(raw) };
      await attempts.insertOne({ ipHash, at: now });
    }
    await upsertSignup(list, parsed.data, now);
    return { ok: true, demo: false };
  } catch (err) {
    console.error("[waitlist] couldn't save a sign-up:", errorSummary(err));
    return { ok: false, reason: "unavailable", values: echoValues(raw) };
  }
}

/* -------------------------------------------------------------- owner view */

export interface WaitlistEntry {
  id: string;
  email: string;
  name: string;
  company: string | null;
  accounts: string;
  plan: string;
  submissions: number;
  createdAt: string;
  updatedAt: string;
}

export interface WaitlistOverview {
  entries: WaitlistEntry[];
  total: number;
  byPlan: Record<string, number>;
}

/** The newest sign-ups and a count per plan. Only for the signed-in owner. */
export async function listWaitlist(limit = 500): Promise<WaitlistOverview> {
  const { list } = await collections();
  const [docs, total, groups] = await Promise.all([
    list.find({}, { sort: { createdAt: -1 }, limit }).toArray(),
    list.countDocuments({}),
    list.aggregate<{ _id: string | null; n: number }>([{ $group: { _id: "$plan", n: { $sum: 1 } } }]).toArray(),
  ]);
  return {
    entries: docs.map((d) => ({
      id: String(d._id),
      email: d.email,
      name: d.name,
      company: d.company ?? null,
      accounts: d.accounts,
      plan: d.plan,
      submissions: d.submissions ?? 1,
      createdAt: d.createdAt.toISOString(),
      updatedAt: (d.updatedAt ?? d.createdAt).toISOString(),
    })),
    total,
    byPlan: Object.fromEntries(groups.map((g) => [g._id ?? "unknown", g.n])),
  };
}
