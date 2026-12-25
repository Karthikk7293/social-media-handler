import "server-only";
import { trustedScope, type WorkspaceScope } from "../db/scope";
import { listConnectedAccounts, platformOf } from "../repositories/accounts";
import { recordAudit } from "../repositories/audit";
import {
  claimPostForPublishing,
  failStuckPostsForJobs,
  findDuePostsForJobs,
  finishPublishing,
  getPostForJob,
  postExists,
  savePublishResults,
  setQstashMessageId,
  toPost,
  type PostDoc,
} from "../repositories/posts";
import { flags } from "../env";
import { PLATFORM_INFO } from "../../lib/platforms/meta";
import { withAccount } from "../platforms/run";
import type { AccountId, Platform, PlatformResult, Post, PostStatus } from "../../lib/types";
import { formatOf } from "../../lib/posts/formats";
import { effectiveText } from "../../lib/posts/validate";
import { schedulePublish } from "./scheduler";

/**
 * The publish pipeline. Three callers, each with the workspace scope the
 * post must belong to:
 * - /api/publish, when a QStash message arrives at the scheduled minute
 *   (deliverPublishMessage: the scope comes from the stored post);
 * - the daily cron (publishDuePosts), the fallback when QStash isn't set
 *   up: every workspace, each post in its own stored scope;
 * - the "Publish now" and "Retry" actions: the signed-in user's scope, so
 *   a post id from another workspace finds nothing.
 *
 * A post goes out once per target account (several accounts per platform
 * are allowed; each gets its platform's text/title/privacy and format: a
 * regular post, a Reel, a Story or a Short). It is claimed
 * atomically (status -> publishing) before anything goes out, so a duplicate
 * QStash delivery, the cron and a click can't post it twice. Each account's
 * outcome is saved as soon as it's known, and a retry only re-sends to the
 * accounts that haven't succeeded.
 */

export type PublishOutcome =
  | { status: "published" | "partial" | "failed"; post: Post }
  | { status: "skipped"; reason: "storage-off" | "not-found" | "not-claimable" };

/** A post stuck in "publishing" this long was interrupted (timeout or crash). */
const STUCK_AFTER_MS = 15 * 60_000;
/**
 * Posts the cron publishes per run, and the time it may spend starting new
 * ones (the cron route allows 300 s; a post started near the end still has
 * time to finish). Anything left over goes out on the next run.
 */
const DUE_BATCH = 25;
const DUE_TIME_BUDGET_MS = 200_000;
/** A QStash message may arrive this early and still count as on time. */
const EARLY_GRACE_MS = 60_000;

function errorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const text = raw.replace(/\s+/g, " ").trim() || "Unknown error";
  return text.length > 400 ? `${text.slice(0, 397)}...` : text;
}

/** The post's final status from its per-account results. */
export function overallStatus(accountIds: readonly AccountId[], results: Post["results"]): "published" | "partial" | "failed" {
  const succeeded = accountIds.filter((id) => results[id]?.status === "published").length;
  if (succeeded === 0) return "failed";
  return succeeded === accountIds.length ? "published" : "partial";
}

export interface PublishOptions {
  /** Also claims failed and partial posts (the Retry button). */
  retry?: boolean;
  /** The user who clicked Publish now / Retry, for the audit log. Null for QStash and the cron. */
  by?: string | null;
}

/**
 * Publishes one post of the workspace in `scope` to each of its target
 * accounts. A post in another workspace is "not-found".
 */
export async function publishPost(scope: WorkspaceScope, postId: string, options: PublishOptions = {}): Promise<PublishOutcome> {
  if (!flags.storage()) return { status: "skipped", reason: "storage-off" };

  const claimable: PostStatus[] = options.retry ? ["draft", "scheduled", "failed", "partial"] : ["draft", "scheduled"];
  const claimed = await claimPostForPublishing(scope, postId, claimable);
  if (!claimed) {
    return { status: "skipped", reason: (await postExists(scope, postId)) ? "not-claimable" : "not-found" };
  }

  const accountIds = claimed.accountIds ?? [];
  const names = new Map((await listConnectedAccounts(scope)).map((a) => [a.id, a.name]));
  const results: Post["results"] = { ...(claimed.results ?? {}) };
  for (const accountId of accountIds) {
    // Already out on this account (a retry after a partial publish): don't post it twice.
    if (results[accountId]?.status === "published") continue;

    results[accountId] = await publishToAccount(
      scope,
      claimed,
      accountId,
      names.get(accountId) ?? results[accountId]?.accountName ?? accountId,
    );
    await savePublishResults(scope, postId, results);
  }

  const status = overallStatus(accountIds, results);
  const final = await finishPublishing(scope, postId, {
    status,
    results,
    publishedAt: status !== "failed" ? (claimed.publishedAt ?? new Date()) : claimed.publishedAt,
  });

  // Who, which workspace, the outcome and where; never the post's text.
  const platforms = [...new Set(accountIds.map((id) => platformOf(id)).filter((p): p is Platform => p !== null))];
  await recordAudit(
    "post.publish",
    { userId: options.by ?? null, workspaceId: scope.workspaceId },
    `${status} on ${platforms.join(", ") || "no platform"} (post ${postId})`,
  );

  if (!final) return { status: "skipped", reason: "not-found" };
  return { status, post: toPost(final) };
}

async function publishToAccount(scope: WorkspaceScope, post: PostDoc, accountId: AccountId, accountName: string): Promise<PlatformResult> {
  const platform: Platform = platformOf(accountId) ?? post.platforms[0] ?? "instagram";
  const override = post.overrides?.[platform] ?? {};
  const base = { platform, accountName };
  try {
    const output = await withAccount(scope, accountId, (account, adapter) =>
      adapter.publish(account, {
        text: effectiveText(post, platform),
        title: PLATFORM_INFO[platform].titleLimit !== null ? override.title?.trim() : undefined,
        privacy: platform === "youtube" ? (override.privacy ?? "public") : undefined,
        media: post.media,
        // Posts saved before formats existed have none: "post", exactly as before.
        format: formatOf(post.overrides, platform),
      }),
    );
    return {
      ...base,
      status: "published",
      externalId: output.externalId,
      ...(output.url ? { url: output.url } : {}),
      at: new Date().toISOString(),
    };
  } catch (err) {
    console.error(`[publish] ${accountId} failed for post ${post._id}`, err);
    return { ...base, status: "failed", error: errorMessage(err), at: new Date().toISOString() };
  }
}

/* ---------- QStash (/api/publish) ---------- */

/** What /api/publish answers QStash with. Every outcome is final (200); only a thrown error asks for a retry. */
export type DeliveryOutcome =
  | { skipped: string }
  | { relayed: true }
  | { status: "published" | "partial" | "failed" };

/**
 * Handles one QStash message `{ postId, at }`. The workspace comes from the
 * stored post, never from the message. A post that's gone, already handled
 * or rescheduled since the message was queued is skipped. A post more than
 * QStash's maximum delay away gets the next relay hop instead.
 * Throws only on transient failures (database, QStash), so QStash retries.
 */
export async function deliverPublishMessage(message: { postId: string; at: string }, now: Date = new Date()): Promise<DeliveryOutcome> {
  if (!flags.storage()) return { skipped: "storage-off" };

  const post = await getPostForJob(message.postId);
  if (!post) return { skipped: "not-found" };
  const scope = trustedScope(post.workspaceId);
  if (post.status !== "scheduled") return { skipped: `status-${post.status}` };
  const at = new Date(message.at);
  if (!post.scheduledAt || Number.isNaN(at.getTime()) || post.scheduledAt.getTime() !== at.getTime()) {
    // Rescheduled since this message was queued; the newer message handles it.
    return { skipped: "stale" };
  }

  if (post.scheduledAt.getTime() > now.getTime() + EARLY_GRACE_MS) {
    // A relay hop (the post is more than QStash's max delay away): queue the next one.
    const messageId = await schedulePublish(post._id, post.scheduledAt, now);
    await setQstashMessageId(scope, post._id, messageId);
    return { relayed: true };
  }

  const outcome = await publishPost(scope, post._id);
  return outcome.status === "skipped" ? { skipped: outcome.reason } : { status: outcome.status };
}

/* ---------- The daily cron ---------- */

/**
 * Publishes every scheduled post whose time has passed, in every workspace.
 * The daily cron calls this; it is the fallback when QStash isn't
 * configured and a safety net when it is. Sequential, capped per run.
 *
 * Posts left in "publishing" by a run that died (timeout, crash) are marked
 * failed first rather than re-sent: some platforms may already have the
 * post, and the saved per-account results say which. Retry sends the rest.
 */
export async function publishDuePosts(now: Date = new Date()): Promise<{ published: number; failed: number }> {
  if (!flags.storage()) return { published: 0, failed: 0 };

  await failStuckPostsForJobs(new Date(now.getTime() - STUCK_AFTER_MS), now);
  const due = await findDuePostsForJobs(now, DUE_BATCH);

  const started = Date.now();
  let published = 0;
  let failed = 0;
  for (const { scope, postId } of due) {
    if (Date.now() - started > DUE_TIME_BUDGET_MS) break;
    try {
      const outcome = await publishPost(scope, postId);
      if (outcome.status === "published" || outcome.status === "partial") published++;
      else if (outcome.status === "failed") failed++;
    } catch (err) {
      failed++;
      console.error(`[publish] could not publish due post ${postId}`, err);
    }
  }
  return { published, failed };
}
