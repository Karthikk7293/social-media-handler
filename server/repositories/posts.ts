import "server-only";
import type { Document, Filter } from "mongodb";
import { defineCollection } from "../db/client";
import { trustedScope, type WorkspaceScope } from "../db/scope";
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

const postsCollection = defineCollection<PostDoc>("posts", [
  { key: { workspaceId: 1, updatedAt: -1 }, name: "workspace_updated" },
  { key: { workspaceId: 1, status: 1, scheduledAt: 1 }, name: "workspace_status_scheduled" },
  // The cron and QStash look for due posts across all workspaces.
  { key: { status: 1, scheduledAt: 1 }, name: "status_scheduled" },
]);

/**
 * Posts, per workspace. Follows server/repositories/accounts.ts:
 * - every function takes a WorkspaceScope first and puts its workspaceId in
 *   every filter and every insert, so a post id from another workspace
 *   matches nothing;
 * - ids are random and made here, never taken from the client;
 * - pages get Post DTOs (ISO strings), never documents.
 *
 * The "ForJobs" functions at the end are for background work only (QStash,
 * the daily cron): they read across workspaces and hand back the scope
 * stored on each document.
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

/** One post, only if it belongs to the workspace. */
function byId(scope: WorkspaceScope, id: string): Filter<PostDoc> {
  return { _id: id, workspaceId: scope.workspaceId };
}

export async function listPosts(scope: WorkspaceScope, options: ListPostsOptions = {}): Promise<Post[]> {
  const filter: Filter<PostDoc> = { workspaceId: scope.workspaceId };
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

export async function countPostsByStatus(scope: WorkspaceScope): Promise<Partial<Record<PostStatus, number>>> {
  const rows = await (await postsCollection())
    .aggregate<{ _id: PostStatus; count: number }>([
      { $match: { workspaceId: scope.workspaceId } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ])
    .toArray();
  return Object.fromEntries(rows.map((r) => [r._id, r.count]));
}

/** The stored post, for server code that needs its timer or results. Never send it to the browser. */
export async function getPostDoc(scope: WorkspaceScope, id: string): Promise<PostDoc | null> {
  return (await postsCollection()).findOne(byId(scope, id));
}

export async function getPost(scope: WorkspaceScope, id: string): Promise<Post | null> {
  const doc = await getPostDoc(scope, id);
  return doc ? toPost(doc) : null;
}

export async function createPost(
  scope: WorkspaceScope,
  content: PostContent,
  options: { status: "draft" | "scheduled"; scheduledAt: Date | null },
): Promise<Post> {
  const now = new Date();
  const doc: PostDoc = {
    _id: crypto.randomUUID(),
    workspaceId: scope.workspaceId,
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
 * gone, in another workspace, or is publishing / already published.
 */
export async function updateEditablePost(
  scope: WorkspaceScope,
  id: string,
  set: Partial<Pick<PostDoc, "status" | "text" | "accountIds" | "platforms" | "overrides" | "media" | "scheduledAt" | "qstashMessageId">>,
): Promise<{ before: PostDoc; after: Post } | null> {
  const before = await (await postsCollection()).findOneAndUpdate(
    { ...byId(scope, id), status: { $in: [...EDITABLE_STATUSES] } },
    { $set: { ...set, updatedAt: new Date() } },
    { returnDocument: "before" },
  );
  if (!before) return null;
  const after = await getPostDoc(scope, id);
  return after ? { before, after: toPost(after) } : null;
}

export async function setQstashMessageId(scope: WorkspaceScope, id: string, messageId: string | null): Promise<void> {
  await (await postsCollection()).updateOne(byId(scope, id), { $set: { qstashMessageId: messageId } });
}

/**
 * Deletes a post in any state except mid-publish (deleting a published post
 * removes it from this app only, not from the platforms). Returns the deleted
 * post, for cancelling its QStash message, or null.
 */
export async function deletePostUnlessPublishing(scope: WorkspaceScope, id: string): Promise<PostDoc | null> {
  return (await postsCollection()).findOneAndDelete({ ...byId(scope, id), status: { $ne: "publishing" } });
}

/* ---------- Publishing (server/services/publishing.ts) ---------- */

/**
 * Claims a post for publishing: moves it to "publishing" atomically, so a
 * duplicate QStash delivery, the cron and a click can't post it twice.
 * Returns the claimed post, or null when it isn't in one of `from`.
 */
export async function claimPostForPublishing(scope: WorkspaceScope, id: string, from: readonly PostStatus[]): Promise<PostDoc | null> {
  return (await postsCollection()).findOneAndUpdate(
    { ...byId(scope, id), status: { $in: [...from] } },
    { $set: { status: "publishing", updatedAt: new Date(), qstashMessageId: null } },
    { returnDocument: "after" },
  );
}

export async function postExists(scope: WorkspaceScope, id: string): Promise<boolean> {
  return (await (await postsCollection()).countDocuments(byId(scope, id), { limit: 1 })) > 0;
}

/** Saves the per-account results so far (the whole map: AccountIds aren't safe as dotted update paths). */
export async function savePublishResults(scope: WorkspaceScope, id: string, results: Post["results"]): Promise<void> {
  await (await postsCollection()).updateOne(byId(scope, id), { $set: { results, updatedAt: new Date() } });
}

/** Ends a publish run with its final status. Returns the post afterwards, or null if it was deleted meanwhile. */
export async function finishPublishing(
  scope: WorkspaceScope,
  id: string,
  set: { status: "published" | "partial" | "failed"; results: Post["results"]; publishedAt: Date | null },
): Promise<PostDoc | null> {
  return (await postsCollection()).findOneAndUpdate(
    byId(scope, id),
    { $set: { ...set, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
}

/* ---------- Workspace deletion ---------- */

/** QStash messages still queued for the workspace's posts. */
export async function listQueuedMessageIds(scope: WorkspaceScope): Promise<string[]> {
  const docs = await (await postsCollection())
    .find({ workspaceId: scope.workspaceId, qstashMessageId: { $type: "string" } }, { projection: { qstashMessageId: 1 } })
    .toArray();
  return docs.map((d) => d.qstashMessageId).filter((id): id is string => typeof id === "string" && id !== "");
}

/** Deletes every post in the workspace (workspace deletion). */
export async function deleteWorkspacePosts(scope: WorkspaceScope): Promise<void> {
  await (await postsCollection()).deleteMany({ workspaceId: scope.workspaceId });
}

/* ---------- Background jobs only (QStash, the daily cron) ---------- */

/** Only documents that belong to a workspace; older ones without one are never matched. */
const IN_A_WORKSPACE: Filter<PostDoc> = { workspaceId: { $type: "string", $ne: "" } };

/**
 * The post a QStash message names, with the workspaceId it is stored under,
 * so the job can act inside trustedScope(doc.workspaceId). Jobs only.
 */
export async function getPostForJob(postId: string): Promise<PostDoc | null> {
  return (await postsCollection()).findOne({ _id: postId, ...IN_A_WORKSPACE });
}

/** Scheduled posts whose time has passed, in every workspace, oldest first. Jobs only. */
export async function findDuePostsForJobs(now: Date, limit: number): Promise<{ scope: WorkspaceScope; postId: string }[]> {
  const docs = await (await postsCollection())
    .find({ status: "scheduled", scheduledAt: { $lte: now }, ...IN_A_WORKSPACE }, { projection: { _id: 1, workspaceId: 1 } })
    .sort({ scheduledAt: 1 })
    .limit(limit)
    .toArray();
  return docs.map((d) => ({ scope: trustedScope(d.workspaceId), postId: d._id }));
}

/**
 * Marks posts left in "publishing" since before `stuckBefore` (a run that
 * died) as failed, in every workspace. Returns how many. Jobs only.
 */
export async function failStuckPostsForJobs(stuckBefore: Date, now: Date): Promise<number> {
  const res = await (await postsCollection()).updateMany(
    { status: "publishing", updatedAt: { $lt: stuckBefore }, ...IN_A_WORKSPACE },
    { $set: { status: "failed", updatedAt: now } },
  );
  return res.modifiedCount;
}
