import "server-only";
import { Client } from "@upstash/qstash";
import { appUrl, config, flags } from "../env";

/**
 * Exact-time publishing through Upstash QStash. A scheduled post gets one
 * delayed QStash message that calls /api/publish at the post's time.
 *
 * QStash's free plan delays a message by at most 7 days, so posts further
 * out get a relay message instead: /api/publish sees the post isn't due yet
 * and queues the next hop, until the last hop lands on the exact minute.
 *
 * Every function is a no-op when QStash isn't configured; then the daily
 * cron (publishDuePosts) publishes due posts once a day.
 *
 * The message carries only the post id and its time, never a workspace:
 * /api/publish reads the workspace from the stored post, so a message can't
 * be pointed at another workspace.
 */

/** Longest single delay we ask QStash for: the free plan's 7 days, minus an hour of headroom. */
export const QSTASH_MAX_DELAY_MS = 7 * 86_400_000 - 3_600_000;

/** What /api/publish receives. `at` ties the message to one scheduled time, so stale messages are ignored. */
export interface PublishMessage {
  postId: string;
  at: string; // ISO
}

/** The URL QStash calls. Also the URL /api/publish verifies the signature against. */
export function publishEndpoint(): string {
  return `${appUrl()}/api/publish`;
}

function client(): Client {
  const c = config();
  return new Client({
    token: c.qstashToken,
    baseUrl: c.qstashUrl,
    enableTelemetry: false,
    devMode: process.env.NODE_ENV === "production" ? false : undefined,
  });
}

/**
 * Queues the message that publishes `postId` at `at` (or the next relay hop
 * towards it). Returns the QStash message id, or null when QStash isn't set up.
 * Throws when QStash refuses the message.
 */
export async function schedulePublish(postId: string, at: Date, now: Date = new Date()): Promise<string | null> {
  if (!flags.scheduler()) return null;
  const deliverAt = Math.min(at.getTime(), now.getTime() + QSTASH_MAX_DELAY_MS);
  const body: PublishMessage = { postId, at: at.toISOString() };
  const res = await client().publishJSON({
    url: publishEndpoint(),
    body,
    notBefore: Math.max(Math.floor(deliverAt / 1000), Math.floor(now.getTime() / 1000)),
    label: "publish-post",
  });
  return res.messageId;
}

/**
 * Cancels a queued message. Never throws: a message that already ran (or was
 * already cancelled) is fine, and a stale message that slips through is
 * ignored by /api/publish because its `at` no longer matches the post.
 */
export async function cancelPublish(messageId: string | null | undefined): Promise<void> {
  if (!messageId || !flags.scheduler()) return;
  try {
    await client().messages.cancel(messageId);
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status !== 404) console.warn("[scheduler] could not cancel QStash message", messageId, err);
  }
}

/** Most message ids per bulk-cancel request. */
const CANCEL_BATCH = 100;

/**
 * Cancels many queued messages (workspace deletion). Never throws, like
 * cancelPublish: anything left over is ignored by /api/publish once the
 * posts are gone.
 */
export async function cancelPublishMany(messageIds: readonly string[]): Promise<void> {
  const ids = [...new Set(messageIds.filter((id) => id !== ""))];
  if (ids.length === 0 || !flags.scheduler()) return;
  for (let i = 0; i < ids.length; i += CANCEL_BATCH) {
    const batch = ids.slice(i, i + CANCEL_BATCH);
    try {
      await client().messages.cancel(batch);
    } catch (err) {
      console.warn(`[scheduler] could not cancel ${batch.length} QStash message(s)`, err);
    }
  }
}
