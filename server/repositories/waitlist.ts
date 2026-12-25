import "server-only";
import type { Document, ObjectId } from "mongodb";
import { defineCollection } from "../db/client";
import type { PlanId } from "../../lib/pricing";
import { RATE_LIMIT, type AccountRange, type SignupInput } from "../../lib/waitlist-schema";

/**
 * The early-access list and its rate-limit log. Not part of any workspace:
 * it's people who asked to be told when accounts open. Only
 * server/services/waitlist.ts uses this.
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

// Index names are left to MongoDB's defaults, which match the ones earlier versions created.
const waitlist = defineCollection<WaitlistDoc>("waitlist", [{ key: { email: 1 }, unique: true }, { key: { createdAt: -1 } }]);
const attempts = defineCollection<AttemptDoc>("waitlist_attempts", [
  { key: { at: 1 }, expireAfterSeconds: RATE_LIMIT.windowMs / 1000 },
  { key: { ipHash: 1, at: -1 } },
]);

export async function countAttemptsSince(ipHash: string, since: Date): Promise<number> {
  return (await attempts()).countDocuments({ ipHash, at: { $gt: since } });
}

export async function recordAttempt(ipHash: string, at: Date): Promise<void> {
  await (await attempts()).insertOne({ ipHash, at });
}

function isDuplicateKey(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === 11000;
}

/** Adds the address, or updates its details if it's already on the list. */
export async function upsertSignup(data: SignupInput, now: Date): Promise<void> {
  const list = await waitlist();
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

export interface SignupListing {
  docs: WaitlistDoc[];
  total: number;
  byPlan: { _id: string | null; n: number }[];
}

export async function listSignups(limit: number): Promise<SignupListing> {
  const list = await waitlist();
  const [docs, total, byPlan] = await Promise.all([
    list.find({}, { sort: { createdAt: -1 }, limit }).toArray(),
    list.countDocuments({}),
    list.aggregate<{ _id: string | null; n: number }>([{ $group: { _id: "$plan", n: { $sum: 1 } } }]).toArray(),
  ]);
  return { docs, total, byPlan };
}

/** Removes one address from the list (when its owner deletes their account). */
export async function deleteSignupByEmail(email: string): Promise<void> {
  await (await waitlist()).deleteOne({ email: email.toLowerCase() });
}
