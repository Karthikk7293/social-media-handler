import "server-only";
import { MongoClient, type Collection, type Db, type Document } from "mongodb";
import { config } from "../env";
import type { AccountId, DailyMetric, MediaItem, Platform, PlatformContent, PlatformResult, PostStatus } from "../../lib/types";

/**
 * MongoDB access. One client per server instance (reused across requests).
 * Only call these when flags.storage() is true.
 */

const globalForMongo = globalThis as unknown as {
  _smhMongo?: Promise<MongoClient>;
  _smhIndexes?: Promise<void>;
};

async function client(): Promise<MongoClient> {
  const uri = config().mongoUri;
  if (!uri) throw new Error("MONGODB_URI is not set");
  if (!globalForMongo._smhMongo) {
    const c = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8_000, appName: "social-media-handler" });
    globalForMongo._smhMongo = c.connect().catch((err) => {
      globalForMongo._smhMongo = undefined;
      throw err;
    });
  }
  return globalForMongo._smhMongo;
}

export async function getDb(): Promise<Db> {
  const db = (await client()).db(config().mongoDb);
  if (!globalForMongo._smhIndexes) {
    globalForMongo._smhIndexes = ensureIndexes(db).catch((err) => {
      globalForMongo._smhIndexes = undefined;
      console.error("[mongo] index setup failed", err);
    });
  }
  await globalForMongo._smhIndexes;
  return db;
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("posts").createIndex({ status: 1, scheduledAt: 1 }),
    db.collection("posts").createIndex({ updatedAt: -1 }),
    db.collection("metrics_daily").createIndex({ accountId: 1, date: 1 }),
    db.collection("metrics_daily").createIndex({ platform: 1, date: 1 }),
    db.collection("accounts").createIndex({ platform: 1 }),
  ]);
}

/* ---------- Document shapes ---------- */

/** A connected account; _id is the AccountId `${platform}:${externalId}`. Tokens are encrypted. */
export interface AccountDoc extends Document {
  _id: AccountId;
  platform: Platform;
  externalId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  accessToken: string; // encrypted
  refreshToken: string | null; // encrypted
  tokenExpiresAt: Date | null;
  scopes: string[];
  /** Platform-specific ids, e.g. { pageId } or { channelId }. */
  extra: Record<string, string>;
  connectedAt: Date;
  lastSyncedAt: Date | null;
  status: "active" | "error";
  lastError: string | null;
}

export interface PostDoc extends Document {
  _id: string;
  status: PostStatus;
  text: string;
  accountIds: AccountId[];
  platforms: Platform[];
  overrides: Partial<Record<Platform, PlatformContent>>;
  media: MediaItem[];
  scheduledAt: Date | null;
  publishedAt: Date | null;
  results: Record<AccountId, PlatformResult>;
  /** QStash message that will publish this post, so it can be cancelled. */
  qstashMessageId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** _id is `${accountId}:${date}`. */
export interface MetricDoc extends DailyMetric, Document {
  _id: string;
  syncedAt: Date;
}

/** Read/replied state for inbox items fetched live from the platforms. _id is the InboxItem id. */
export interface InboxStateDoc extends Document {
  _id: string;
  read: boolean;
  readAt: Date | null;
  repliedAt: Date | null;
}

export async function collection<T extends Document>(name: "accounts" | "posts" | "metrics_daily" | "inbox_state"): Promise<Collection<T>> {
  return (await getDb()).collection<T>(name);
}

export const accountsCollection = () => collection<AccountDoc>("accounts");
export const postsCollection = () => collection<PostDoc>("posts");
export const metricsCollection = () => collection<MetricDoc>("metrics_daily");
export const inboxStateCollection = () => collection<InboxStateDoc>("inbox_state");
