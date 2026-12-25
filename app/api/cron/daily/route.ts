import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { syncAllAccounts } from "@/server/services/analytics-sync";
import { config, flags } from "@/server/env";
import { publishDuePosts } from "@/server/services/publishing";

export const maxDuration = 300;

/**
 * The once-a-day job (vercel.json), for every workspace. Vercel sends
 * `Authorization: Bearer <CRON_SECRET>`; nothing else can start it.
 * 1. Publishes scheduled posts that are due (the fallback when QStash isn't set, and a safety net when it is).
 * 2. Syncs analytics for every live account (refreshing tokens on the way).
 * The response and the log carry counts only, never account or workspace details.
 */
function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function authorized(request: NextRequest): boolean {
  const secret = config().cronSecret;
  if (!secret) return false;
  // Comparing fixed-length digests keeps the check constant-time whatever the header's length.
  return timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!flags.live()) return NextResponse.json({ skipped: "the app isn't live yet" });

  const startedAt = new Date();
  const [publishing, analytics] = await Promise.allSettled([publishDuePosts(startedAt), syncAllAccounts()]);

  const summary = {
    startedAt: startedAt.toISOString(),
    publishing: publishing.status === "fulfilled" ? publishing.value : { error: String(publishing.reason) },
    analytics:
      analytics.status === "fulfilled"
        ? {
            accounts: analytics.value.length,
            failed: analytics.value.filter((r) => r.error).length,
            days: analytics.value.reduce((sum, r) => sum + r.days, 0),
          }
        : { error: String(analytics.reason) },
  };
  console.log("[cron] daily", JSON.stringify(summary));
  return NextResponse.json(summary);
}
