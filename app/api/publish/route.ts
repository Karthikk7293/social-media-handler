import { Receiver } from "@upstash/qstash";
import { NextResponse } from "next/server";
import { z } from "zod";
import { config, flags } from "@/server/env";
import { publishPost } from "@/server/services/publishing";
import { publishEndpoint, schedulePublish } from "@/server/services/scheduler";
import { getPostDoc, setQstashMessageId } from "@/server/repositories/posts";

export const maxDuration = 300;

/**
 * QStash calls this at a scheduled post's time. Only signed QStash requests
 * are accepted (signature checked against this exact URL).
 *
 * Idempotent: the post is claimed atomically before publishing, and a
 * message for a post that's gone, already handled or rescheduled is
 * answered 200 so QStash doesn't retry it. Only transient failures
 * (database unreachable, QStash refusing a relay hop) return 5xx, which
 * QStash retries.
 */

const messageSchema = z.object({
  postId: z.string().min(1).max(64),
  at: z.iso.datetime({ offset: true }),
});

/** A message may arrive this early and still count as on time. */
const EARLY_GRACE_MS = 60_000;

function done(body: Record<string, unknown>) {
  return NextResponse.json({ ok: true, ...body });
}

export async function POST(request: Request) {
  const c = config();
  if (!c.qstashCurrentSigningKey || !c.qstashNextSigningKey) {
    return NextResponse.json({ error: "QStash signing keys aren't configured." }, { status: 401 });
  }

  const signature = request.headers.get("upstash-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 401 });

  const body = await request.text();
  try {
    await new Receiver({
      currentSigningKey: c.qstashCurrentSigningKey,
      nextSigningKey: c.qstashNextSigningKey,
      devMode: process.env.NODE_ENV === "production" ? false : undefined,
    }).verify({ signature, body, url: publishEndpoint(), clockTolerance: 5 });
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  let message: z.infer<typeof messageSchema>;
  try {
    message = messageSchema.parse(JSON.parse(body));
  } catch {
    // Signed but not ours to understand: retrying won't help.
    return done({ skipped: "bad-message" });
  }

  if (!flags.storage()) return done({ skipped: "storage-off" });

  try {
    const post = await getPostDoc(message.postId);
    if (!post) return done({ skipped: "not-found" });
    if (post.status !== "scheduled") return done({ skipped: `status-${post.status}` });
    if (!post.scheduledAt || post.scheduledAt.toISOString() !== new Date(message.at).toISOString()) {
      // Rescheduled since this message was queued; the newer message handles it.
      return done({ skipped: "stale" });
    }

    const now = new Date();
    if (post.scheduledAt.getTime() > now.getTime() + EARLY_GRACE_MS) {
      // A relay hop (the post is more than QStash's max delay away): queue the next one.
      const messageId = await schedulePublish(post._id, post.scheduledAt, now);
      await setQstashMessageId(post._id, messageId);
      return done({ relayed: true });
    }

    const outcome = await publishPost(post._id);
    return done(outcome.status === "skipped" ? { skipped: outcome.reason } : { status: outcome.status });
  } catch (err) {
    console.error("[api/publish] transient failure", err);
    return NextResponse.json({ error: "Temporary failure; QStash will retry." }, { status: 503 });
  }
}
