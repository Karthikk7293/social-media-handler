import "server-only";
import { listConnectedAccounts, platformOf } from "../repositories/accounts";
import { postsCollection, type PostDoc } from "../repositories/posts";
import { flags } from "../env";
import { PLATFORM_INFO } from "../../lib/platforms/meta";
import { withAccount } from "../platforms/run";
import type { AccountId, Platform, PlatformResult, Post, PostStatus } from "../../lib/types";
import { formatOf } from "../../lib/posts/formats";
import { toPost } from "../repositories/posts";
import { effectiveText } from "../../lib/posts/validate";

/**
 * The publish pipeline. Three callers:
 * - /api/publish, when a QStash message arrives at the scheduled minute;
 * - the daily cron (publishDuePosts), the fallback when QStash isn't set up;
 * - the "Publish now" and "Retry" actions.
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

/**
 * Publishes one post to each of its target accounts.
 * `retry` also claims failed and partial posts (the Retry button).
 */
export async function publishPost(postId: string, options: { retry?: boolean } = {}): Promise<PublishOutcome> {
  if (!flags.storage()) return { status: "skipped", reason: "storage-off" };
  const posts = await postsCollection();

  const claimable: PostStatus[] = options.retry ? ["draft", "scheduled", "failed", "partial"] : ["draft", "scheduled"];
  const claimed = await posts.findOneAndUpdate(
    { _id: postId, status: { $in: claimable } },
    { $set: { status: "publishing", updatedAt: new Date(), qstashMessageId: null } },
    { returnDocument: "after" },
  );
  if (!claimed) {
    const exists = await posts.countDocuments({ _id: postId }, { limit: 1 });
    return { status: "skipped", reason: exists ? "not-claimable" : "not-found" };
  }

  const accountIds = claimed.accountIds ?? [];
  const names = new Map((await listConnectedAccounts()).map((a) => [a.id, a.name]));
  const results: Post["results"] = { ...(claimed.results ?? {}) };
  for (const accountId of accountIds) {
    // Already out on this account (a retry after a partial publish): don't post it twice.
    if (results[accountId]?.status === "published") continue;

    results[accountId] = await publishToAccount(claimed, accountId, names.get(accountId) ?? results[accountId]?.accountName ?? accountId);
    // The whole map is written each time (AccountIds aren't safe as dotted update paths).
    await posts.updateOne({ _id: postId }, { $set: { results, updatedAt: new Date() } });
  }

  const status = overallStatus(accountIds, results);
  const finishedAt = new Date();
  const final = await posts.findOneAndUpdate(
    { _id: postId },
    {
      $set: {
        status,
        results,
        publishedAt: status !== "failed" ? (claimed.publishedAt ?? finishedAt) : claimed.publishedAt,
        updatedAt: finishedAt,
      },
    },
    { returnDocument: "after" },
  );
  if (!final) return { status: "skipped", reason: "not-found" };
  return { status, post: toPost(final) };
}

async function publishToAccount(post: PostDoc, accountId: AccountId, accountName: string): Promise<PlatformResult> {
  const platform: Platform = platformOf(accountId) ?? post.platforms[0] ?? "instagram";
  const override = post.overrides?.[platform] ?? {};
  const base = { platform, accountName };
  try {
    const output = await withAccount(accountId, (account, adapter) =>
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

/**
 * Posts left in "publishing" by a run that died (timeout, crash) are marked
 * failed rather than re-sent: some platforms may already have the post, and
 * the saved per-platform results say which. Retry then sends the rest.
 */
async function failStuckPosts(now: Date): Promise<number> {
  const res = await (await postsCollection()).updateMany(
    { status: "publishing", updatedAt: { $lt: new Date(now.getTime() - STUCK_AFTER_MS) } },
    { $set: { status: "failed", updatedAt: now } },
  );
  return res.modifiedCount;
}

/**
 * Publishes every scheduled post whose time has passed. The daily cron calls
 * this; it is the fallback when QStash isn't configured and a safety net
 * when it is. Sequential, capped per run.
 */
export async function publishDuePosts(now: Date = new Date()): Promise<{ published: number; failed: number }> {
  if (!flags.storage()) return { published: 0, failed: 0 };

  await failStuckPosts(now);

  const due = await (await postsCollection())
    .find({ status: "scheduled", scheduledAt: { $lte: now } }, { projection: { _id: 1 } })
    .sort({ scheduledAt: 1 })
    .limit(DUE_BATCH)
    .toArray();

  const started = Date.now();
  let published = 0;
  let failed = 0;
  for (const { _id } of due) {
    if (Date.now() - started > DUE_TIME_BUDGET_MS) break;
    try {
      const outcome = await publishPost(_id);
      if (outcome.status === "published" || outcome.status === "partial") published++;
      else if (outcome.status === "failed") failed++;
    } catch (err) {
      failed++;
      console.error(`[publish] could not publish due post ${_id}`, err);
    }
  }
  return { published, failed };
}
