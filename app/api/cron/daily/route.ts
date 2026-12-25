import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { syncAllAccounts } from "@/server/services/analytics-sync";
import { config, flags } from "@/server/env";
import { publishDuePosts } from "@/server/services/publishing";

export const maxDuration = 300;

/**
 * The once-a-day job (vercel.json). Vercel sends `Authorization: Bearer <CRON_SECRET>`.
 * 1. Publishes scheduled posts that are due (the fallback when QStash isn't set, and a safety net when it is).
 * 2. Syncs analytics for every live account (refreshing tokens on the way).
 */
function authorized(request: NextRequest): boolean {
  const secret = config().cronSecret;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!flags.storage()) return NextResponse.json({ skipped: "demo workspace" });

  const startedAt = new Date();
  const [publishing, analytics] = await Promise.allSettled([publishDuePosts(startedAt), syncAllAccounts()]);

  const summary = {
    startedAt: startedAt.toISOString(),
    publishing: publishing.status === "fulfilled" ? publishing.value : { error: String(publishing.reason) },
    analytics: analytics.status === "fulfilled" ? analytics.value : { error: String(analytics.reason) },
  };
  console.log("[cron] daily", JSON.stringify(summary));
  return NextResponse.json(summary);
}
