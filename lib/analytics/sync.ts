import "server-only";
import type { Platform } from "../types";

/**
 * PLACEHOLDER (owned by the analytics slice).
 * Pulls daily metrics for a connected platform into MongoDB.
 */
export async function syncPlatformMetrics(platform: Platform): Promise<{ platform: Platform; days: number }> {
  return { platform, days: 0 };
}

/** Syncs every live platform; used by the daily cron. Never throws for one platform's failure. */
export async function syncAllPlatforms(): Promise<{ platform: Platform; days: number; error?: string }[]> {
  return [];
}
