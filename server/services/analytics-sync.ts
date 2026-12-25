import "server-only";
import { markAccountError, markAccountSynced, platformOf } from "../repositories/accounts";
import { metricsCollection } from "../repositories/metrics";
import { config, flags } from "../env";
import { getWorkspaceMode } from "./workspace-mode";
import { PLATFORMS } from "../../lib/platforms/meta";
import { PlatformApiError } from "../platforms/adapter";
import { withAccount } from "../platforms/run";
import { addDays, dateKey } from "../../lib/range";
import type { AccountId, DailyMetric, DateKey, Platform } from "../../lib/types";

/**
 * Pulls daily metrics from the platforms into `metrics_daily` (one row per
 * account per day), where the analytics pages read them. Runs from the daily
 * cron, after an account is connected, and once on first view of an account
 * that has never been synced (server/services/analytics.ts).
 */

/** How far back the first sync reaches, and the most any later sync asks for. */
export const SYNC_HISTORY_DAYS = 90;
/** Platforms revise recent numbers for a few days, so later syncs re-fetch these. */
const REFETCH_DAYS = 3;

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export interface AccountSyncResult {
  accountId: AccountId;
  platform: Platform;
  days: number;
  error?: string;
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

function countOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}

/** Keeps only well-formed days inside the requested window, with clean numbers, stamped with this account. */
function cleanMetrics(
  accountId: AccountId,
  platform: Platform,
  metrics: readonly DailyMetric[],
  since: DateKey,
  until: DateKey,
): DailyMetric[] {
  const byDate = new Map<DateKey, DailyMetric>();
  for (const m of metrics) {
    if (!m || !DATE_KEY.test(m.date) || m.date < since || m.date > until) continue;
    byDate.set(m.date, {
      platform,
      accountId,
      date: m.date,
      followers: countOrNull(m.followers),
      views: count(m.views),
      reach: countOrNull(m.reach),
      engagements: count(m.engagements),
      likes: count(m.likes),
      comments: count(m.comments),
      shares: count(m.shares),
      postsPublished: count(m.postsPublished),
    });
  }
  return [...byDate.values()];
}

/** The platform has app keys, and reading it is free or paid reads are switched on (X). */
function readsAllowed(platform: Platform): boolean {
  return flags.platformApp(platform) && (platform !== "x" || config().xEnableReads);
}

/**
 * Fetches the days missing from `metrics_daily` for one account and upserts
 * them. First sync: the last 90 days. Later: from 3 days before the latest
 * stored day to yesterday (at most 90 days). Does nothing in a demo workspace
 * or when the platform's numbers aren't live (X without paid reads). Throws
 * when the account isn't connected or its API fails, after recording the
 * error on the account.
 */
export async function syncAccountMetrics(accountId: AccountId): Promise<AccountSyncResult> {
  const platform = platformOf(accountId);
  if (!platform) throw new Error(`Not an account id: ${accountId}`);
  if (!flags.storage() || !readsAllowed(platform)) return { accountId, platform, days: 0 };

  try {
    const metrics = await metricsCollection();
    const until = addDays(dateKey(new Date()), -1);
    const earliest = addDays(until, -(SYNC_HISTORY_DAYS - 1));
    const latest = await metrics.find({ accountId }, { projection: { date: 1 } }).sort({ date: -1 }).limit(1).next();
    const fromLatest = latest ? addDays(latest.date, -REFETCH_DAYS) : earliest;
    const since = fromLatest < earliest ? earliest : fromLatest > until ? until : fromLatest;

    const fetched = await withAccount(accountId, (account, adapter) => adapter.fetchDailyMetrics(account, since, until));
    const days = cleanMetrics(accountId, platform, fetched, since, until);

    if (days.length > 0) {
      const syncedAt = new Date();
      await metrics.bulkWrite(
        days.map((m) => ({
          updateOne: {
            filter: { _id: `${accountId}:${m.date}` },
            update: { $set: { ...m, syncedAt } },
            upsert: true,
          },
        })),
        { ordered: false },
      );
    }
    await markAccountSynced(accountId);
    return { accountId, platform, days: days.length };
  } catch (err) {
    // withAccount already recorded a "reconnect" message for revoked tokens; keep it.
    if (!(err instanceof PlatformApiError && err.authError)) {
      const message = err instanceof Error ? err.message : String(err);
      await markAccountError(accountId, `Analytics sync failed: ${message}`).catch(() => undefined);
    }
    throw err;
  }
}

/** Syncs every connected account whose platform shows live data; used by the daily cron. Never throws. */
export async function syncAllAccounts(): Promise<AccountSyncResult[]> {
  if (!flags.storage()) return [];
  let targets: { id: AccountId; platform: Platform }[];
  try {
    const mode = await getWorkspaceMode();
    targets = PLATFORMS.filter((p) => mode.platforms[p].liveData).flatMap((p) => mode.platforms[p].accounts);
  } catch (err) {
    console.error("[analytics] could not read the workspace mode", err);
    return [];
  }

  const settled = await Promise.allSettled(targets.map((a) => syncAccountMetrics(a.id)));
  return settled.map((result, i) => {
    if (result.status === "fulfilled") return result.value;
    const { id, platform } = targets[i];
    const error = result.reason instanceof Error ? result.reason.message : String(result.reason);
    console.error(`[analytics] sync failed for ${id}`, result.reason);
    return { accountId: id, platform, days: 0, error };
  });
}
