import "server-only";
import { accountExists, listAccountsForJobs, markAccountError, markAccountSynced, platformOf } from "../repositories/accounts";
import { latestMetricDate, upsertAccountMetrics } from "../repositories/metrics";
import type { WorkspaceScope } from "../db/scope";
import { config, flags } from "../env";
import { NotImplementedError, PlatformApiError } from "../platforms/adapter";
import { withAccount } from "../platforms/run";
import { settleWithLimit } from "../../lib/analytics/settle";
import { addDays, dateKey } from "../../lib/range";
import type { AccountId, DailyMetric, DateKey, Platform } from "../../lib/types";

/**
 * Pulls daily metrics from the platforms into `metrics_daily` (one row per
 * account per day, per workspace), where the analytics pages read them.
 * Runs from the daily cron for every workspace, after an account is
 * connected, and once on first view of an account that has never been
 * synced (server/services/analytics.ts).
 *
 * Every function here takes the workspace scope from its caller: a signed-in
 * user's own workspace, or (cron) the workspace stored on the account.
 */

/** How far back the first sync reaches, and the most any later sync asks for. */
export const SYNC_HISTORY_DAYS = 90;
/** Platforms revise recent numbers for a few days, so later syncs re-fetch these. */
const REFETCH_DAYS = 3;
/** Accounts the daily cron syncs at once (the database pool is small, and platform APIs rate-limit). */
const CRON_CONCURRENCY = 4;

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
 * Text that is safe to store on the account and show its owner: platform
 * errors as they are, anything else (database, network) as a general line.
 * The details go to the server log.
 */
export function syncErrorMessage(err: unknown): string {
  if (err instanceof PlatformApiError || err instanceof NotImplementedError) return err.message;
  if (err instanceof Error && err.message === "That account is no longer connected") return err.message;
  return "Something went wrong on our side. Try again in a few minutes.";
}

/**
 * Fetches the days missing from `metrics_daily` for one account in the
 * workspace and upserts them. First sync: the last 90 days. Later: from 3
 * days before the latest stored day to yesterday (at most 90 days). Does
 * nothing when the app can't save data or the platform's numbers aren't live
 * (no app keys, or X without paid reads). Throws when the account isn't
 * connected in this workspace or its API fails, after recording the error on
 * the account.
 */
export async function syncAccountMetrics(scope: WorkspaceScope, accountId: AccountId): Promise<AccountSyncResult> {
  const platform = platformOf(accountId);
  if (!platform) throw new Error(`Not an account id: ${accountId}`);
  if (!flags.storage() || !readsAllowed(platform)) return { accountId, platform, days: 0 };

  try {
    const until = addDays(dateKey(new Date()), -1);
    const earliest = addDays(until, -(SYNC_HISTORY_DAYS - 1));
    const latest = await latestMetricDate(scope, accountId);
    const fromLatest = latest ? addDays(latest, -REFETCH_DAYS) : earliest;
    const since = fromLatest < earliest ? earliest : fromLatest > until ? until : fromLatest;

    const fetched = await withAccount(scope, accountId, (account, adapter) => adapter.fetchDailyMetrics(account, since, until));
    const days = cleanMetrics(accountId, platform, fetched, since, until);

    // The platform call can take a while. If the account (or the whole workspace) was deleted meanwhile,
    // don't write its numbers back: the person asked for them to be gone.
    if (!(await accountExists(scope, accountId))) return { accountId, platform, days: 0 };
    await upsertAccountMetrics(scope, accountId, days);
    await markAccountSynced(scope, accountId);
    return { accountId, platform, days: days.length };
  } catch (err) {
    // withAccount already recorded a "reconnect" message for revoked tokens; keep it.
    if (!(err instanceof PlatformApiError && err.authError)) {
      await markAccountError(scope, accountId, `Analytics sync failed: ${syncErrorMessage(err)}`).catch(() => undefined);
    }
    throw err;
  }
}

/**
 * Syncs every connected account in every workspace whose platform shows live
 * data; used by the daily cron. Each account is synced in the workspace it is
 * stored in. Never throws.
 */
export async function syncAllAccounts(): Promise<AccountSyncResult[]> {
  if (!flags.storage()) return [];
  let targets: { scope: WorkspaceScope; accountId: AccountId; platform: Platform }[];
  try {
    targets = (await listAccountsForJobs()).filter((a) => readsAllowed(a.platform));
  } catch (err) {
    console.error("[analytics] could not list the accounts to sync", err);
    return [];
  }

  const settled = await settleWithLimit(targets, CRON_CONCURRENCY, (a) => syncAccountMetrics(a.scope, a.accountId));
  return settled.map((result, i) => {
    if (result.status === "fulfilled") return result.value;
    const { accountId, platform } = targets[i];
    console.error(`[analytics] sync failed for ${accountId}`, result.reason);
    return { accountId, platform, days: 0, error: syncErrorMessage(result.reason) };
  });
}
