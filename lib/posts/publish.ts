import "server-only";

/**
 * PLACEHOLDER (owned by the publishing slice).
 * Publishes every scheduled post whose time has passed; used by the daily
 * cron as the fallback when QStash isn't configured, and as a safety net.
 */
export async function publishDuePosts(now: Date = new Date()): Promise<{ published: number; failed: number }> {
  void now;
  return { published: 0, failed: 0 };
}
