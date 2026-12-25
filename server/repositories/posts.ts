import "server-only";
import type { Document, Filter } from "mongodb";
import { defineCollection } from "../db/client";
import type { WorkspaceScope } from "../db/scope";
import type { AccountId, MediaItem, Platform, PlatformContent, PlatformResult, Post, PostStatus } from "../../lib/types";

/** _id is a random id generated here; workspaceId scopes every query. */
export interface PostDoc extends Document {
  _id: string;
  workspaceId: string;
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

export const postsCollection = defineCollection<PostDoc>("posts", [
  { key: { workspaceId: 1, updatedAt: -1 }, name: "workspace_updated" },
  { key: { workspaceId: 1, status: 1, scheduledAt: 1 }, name: "workspace_status_scheduled" },
  // The cron and QStash look for due posts across all workspaces.
  { key: { status: 1, scheduledAt: 1 }, name: "status_scheduled" },
]);

/** Deletes every post in the workspace (workspace deletion). */
export async function deleteWorkspacePosts(scope: WorkspaceScope): Promise<void> {
  await (await postsCollection()).deleteMany({ workspaceId: scope.workspaceId });
}

/**
 * Posts in MongoDB. Maps PostDoc (Dates) to Post (ISO strings) so nothing
 * Mongo-shaped reaches a page. Callers check flags.storage() and the session
 * first.
 */

/** Statuses a post can be edited, rescheduled or deleted in. */
export const EDITABLE_STATUSES: readonly PostStatus[] = ["draft", "scheduled", "failed", "partial"];

export function toPost(doc: PostDoc): Post {
  return {
    id: doc._id,
    status: doc.status,
    text: doc.text,
    accountIds: doc.accountIds ?? [],
    platforms: doc.platforms,
    overrides: doc.overrides ?? {},
    media: doc.media ?? [],
    scheduledAt: doc.scheduledAt ? doc.scheduledAt.toISOString() : null,
    publishedAt: doc.publishedAt ? doc.publishedAt.toISOString() : null,
    results: doc.results ?? {},
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export interface PostContent {
  text: string;
  /** Target accounts. */
  accountIds: AccountId[];
  /** Platforms of those accounts (derived server-side, never taken from the client). */
  platforms: Platform[];
  overrides: Partial<Record<Platform, PlatformContent>>;
  media: MediaItem[];
}

export interface ListPostsOptions {
  status?: PostStatus | readonly PostStatus[];
  /** Posts planned or published in [from, to). */
  from?: Date;
  to?: Date;
  limit?: number;
}

export async function listPosts(options: ListPostsOptions = {}): Promise<Post[]> {
  const filter: Filter<PostDoc> = {};
  if (options.status !== undefined) {
    const statuses = typeof options.status === "string" ? [options.status] : [...options.status];
    filter.status = { $in: statuses };
  }
  if (options.from || options.to) {
    const range: { $gte?: Date; $lt?: Date } = {};
    if (options.from) range.$gte = options.from;
    if (options.to) range.$lt = options.to;
    filter.$or = [{ scheduledAt: range }, { publishedAt: range }];
  }
  const docs = await (await postsCollection())
    .find(filter)
    .sort({ updatedAt: -1 })
    .limit(Math.min(Math.max(options.limit ?? 500, 1), 1000))
    .toArray();
  return docs.map(toPost);
}

export async function countPostsByStatus(): Promise<Partial<Record<PostStatus, number>>> {
  const rows = await (await postsCollection())
    .aggregate<{ _id: PostStatus; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }])
    .toArray();
  return Object.fromEntries(rows.map((r) => [r._id, r.count]));
}

export async function getPostDoc(id: string): Promise<PostDoc | null> {
  return (await postsCollection()).findOne({ _id: id });
}

export async function getPost(id: string): Promise<Post | null> {
  const doc = await getPostDoc(id);
  return doc ? toPost(doc) : null;
}

export async function createPost(
  content: PostContent,
  options: { status: "draft" | "scheduled"; scheduledAt: Date | null },
): Promise<Post> {
  const now = new Date();
  const doc: PostDoc = {
    _id: crypto.randomUUID(),
    status: options.status,
    text: content.text,
    accountIds: content.accountIds,
    platforms: content.platforms,
    overrides: content.overrides,
    media: content.media,
    scheduledAt: options.scheduledAt,
    publishedAt: null,
    results: {},
    qstashMessageId: null,
    createdAt: now,
    updatedAt: now,
  };
  await (await postsCollection()).insertOne(doc);
  return toPost(doc);
}

/**
 * Updates an editable post. Returns the post before the change (so callers
 * can cancel its old QStash message) and after, or null when the post is
 * gone or is publishing / already published.
 */
export async function updateEditablePost(
  id: string,
  set: Partial<Pick<PostDoc, "status" | "text" | "accountIds" | "platforms" | "overrides" | "media" | "scheduledAt" | "qstashMessageId">>,
): Promise<{ before: PostDoc; after: Post } | null> {
  const before = await (await postsCollection()).findOneAndUpdate(
    { _id: id, status: { $in: [...EDITABLE_STATUSES] } },
    { $set: { ...set, updatedAt: new Date() } },
    { returnDocument: "before" },
  );
  if (!before) return null;
  const after = await getPostDoc(id);
  return after ? { before, after: toPost(after) } : null;
}

export async function setQstashMessageId(id: string, messageId: string | null): Promise<void> {
  await (await postsCollection()).updateOne({ _id: id }, { $set: { qstashMessageId: messageId } });
}

/**
 * Deletes a post in any state except mid-publish (deleting a published post
 * removes it from this app only, not from the platforms). Returns the deleted
 * post, for cancelling its QStash message, or null.
 */
export async function deletePostUnlessPublishing(id: string): Promise<PostDoc | null> {
  return (await postsCollection()).findOneAndDelete({ _id: id, status: { $ne: "publishing" } });
}
