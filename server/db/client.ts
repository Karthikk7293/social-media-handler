import "server-only";
import { MongoClient, type Collection, type Db, type Document, type IndexDescription } from "mongodb";
import { config } from "../env";

/**
 * The MongoDB connection. One client per server instance, reused across
 * requests, with a small pool: this app can share a free Atlas cluster with
 * other apps (the portfolio uses the same one), and M0 allows 500
 * connections in total.
 *
 * Everything lives in its own database (MONGODB_DB, "social_media_handler"
 * by default), so collections never mix with another app's on the cluster.
 *
 * Only repositories (server/repositories/*) import this.
 */

const g = globalThis as unknown as {
  _smhMongo?: Promise<MongoClient>;
  _smhIndexes?: Map<string, Promise<void>>;
};

async function client(): Promise<MongoClient> {
  const uri = config().mongoUri;
  if (!uri) throw new Error("MONGODB_URI is not set");
  if (!g._smhMongo) {
    const c = new MongoClient(uri, {
      appName: "social-media-handler",
      maxPoolSize: 5,
      maxIdleTimeMS: 60_000,
      serverSelectionTimeoutMS: 8_000,
    });
    g._smhMongo = c.connect().catch((err) => {
      g._smhMongo = undefined;
      throw err;
    });
  }
  return g._smhMongo;
}

export async function getDb(): Promise<Db> {
  return (await client()).db(config().mongoDb);
}

/**
 * Declares a collection and its indexes. Returns a getter; the indexes are
 * created once per server instance, the first time the collection is used
 * (createIndexes is a no-op when they already exist).
 */
export function defineCollection<T extends Document>(name: string, indexes: IndexDescription[] = []): () => Promise<Collection<T>> {
  return async () => {
    const db = await getDb();
    const collection = db.collection<T>(name);
    if (indexes.length > 0) {
      g._smhIndexes ??= new Map();
      let ready = g._smhIndexes.get(name);
      if (!ready) {
        ready = collection
          .createIndexes(indexes)
          .then(() => undefined)
          .catch((err: unknown) => {
            g._smhIndexes?.delete(name);
            console.error(`[mongo] index setup for ${name} failed:`, err instanceof Error ? err.message : err);
          });
        g._smhIndexes.set(name, ready);
      }
      await ready;
    }
    return collection;
  };
}
