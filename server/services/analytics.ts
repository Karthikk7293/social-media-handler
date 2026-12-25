import "server-only";
import { cache } from "react";
import { metricsCollection } from "../repositories/metrics";
import { getWorkspaceMode } from "./workspace-mode";
import { PLATFORM_INFO, PLATFORMS } from "../../lib/platforms/meta";
import { withAccount } from "../platforms/run";
import { daysBetween, periodsFor, type Period, type RangeDays } from "../../lib/range";
import type { AccountId, ConnectedAccountView, DailyMetric, Platform, PlatformMode, TopPost } from "../../lib/types";
import {
  combineDays,
  dataMix,
  fillDays,
  rankTopPosts,
  summarize,
  toDayPoints,
  type AccountRef,
  type DataMix,
  type DayPoint,
  type PeriodSummary,
  type SourceInfo,
} from "../../lib/analytics/aggregate";
import { demoSeries, demoTopPosts } from "../demo/analytics";
import { syncAccountMetrics } from "./analytics-sync";

/**
 * The analytics data access layer. Every number the dashboard, analytics and
 * reports pages show comes from here: live rows from `metrics_daily` for
 * accounts on platforms whose mode says liveData, demo numbers for the rest.
 * Results carry each platform's source so the UI can badge what is demo.
 *
 * The unit is the account (several per platform are allowed). Platform
 * numbers are the sum of that platform's accounts; overall numbers are the
 * sum of every account in scope.
 */

export const TOP_POSTS_LIMIT = 6;

/** One account's numbers. */
export interface AccountSeries {
  account: AccountRef;
  source: SourceInfo;
  /** Every day of the current period, oldest first. */
  current: DailyMetric[];
  /** Every day of the previous period of the same length. */
  previous: DailyMetric[];
  summary: PeriodSummary;
  /** Live, but nothing has been synced for the current period yet. */
  empty: boolean;
  /** Reading or syncing the live numbers failed; the series is empty. */
  error: string | null;
}

/** One platform's accounts and their sum. */
export interface PlatformGroup {
  platform: Platform;
  source: SourceInfo;
  accounts: AccountSeries[];
  current: DayPoint[];
  previous: DayPoint[];
  summary: PeriodSummary;
}

export interface AnalyticsView {
  range: RangeDays;
  period: Period;
  previousPeriod: Period;
  /** The account the view is narrowed to, or null for every account in scope. */
  account: AccountRef | null;
  /** The accounts in scope, for the account filter. */
  accountOptions: AccountRef[];
  /** Platforms in scope that have accounts in the view, in platform order. */
  groups: PlatformGroup[];
  /** Every account in the view added together, every day of the current period. */
  current: DayPoint[];
  previous: DayPoint[];
  summary: PeriodSummary;
  /** Whether the totals are live, demo, or a mix of both. */
  mix: DataMix;
  livePlatforms: Platform[];
  demoPlatforms: Platform[];
}

export type Overview = AnalyticsView;

export interface PlatformAnalytics extends AnalyticsView {
  platform: Platform;
  source: SourceInfo;
}

export interface Report extends AnalyticsView {
  scope: Platform | "all";
  generatedAt: string;
}

export interface TopPostsResult {
  posts: TopPost[];
  /** Accounts whose posts are demo posts. */
  demoAccounts: AccountId[];
  /** Account names, for labeling posts when several accounts are listed. */
  accountNames: Record<AccountId, string>;
  /** Accounts whose live posts couldn't be loaded. */
  errors: { accountId: AccountId; platform: Platform; accountName: string; message: string }[];
}

function errorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return message.length > 240 ? `${message.slice(0, 237)}...` : message;
}

function sourceInfo(mode: PlatformMode): SourceInfo {
  return { platform: mode.platform, live: mode.liveData, state: mode.state, reason: mode.reason };
}

function toRef(a: ConnectedAccountView): AccountRef {
  return { id: a.id, platform: a.platform, name: a.name, handle: a.handle, avatarUrl: a.avatarUrl, lastSyncedAt: a.lastSyncedAt };
}

/* ---------- Live rows ---------- */

async function readStored(account: AccountRef, since: string, until: string): Promise<DailyMetric[]> {
  const docs = await (await metricsCollection())
    .find({ accountId: account.id, date: { $gte: since, $lte: until } })
    .sort({ date: 1 })
    .toArray();
  return docs.map((d) => ({
    platform: account.platform,
    accountId: account.id,
    date: d.date,
    followers: d.followers ?? null,
    views: d.views ?? 0,
    reach: d.reach ?? null,
    engagements: d.engagements ?? 0,
    likes: d.likes ?? 0,
    comments: d.comments ?? 0,
    shares: d.shares ?? 0,
    postsPublished: d.postsPublished ?? 0,
  }));
}

/**
 * A newly connected account has no rows until it is synced, so its first
 * view syncs it once. Concurrent views share one sync, and a failed or empty
 * attempt isn't retried for a while.
 */
const FIRST_SYNC_RETRY_MS = 10 * 60_000;
const firstSyncs = new Map<AccountId, { at: number; result: Promise<string | null> }>();

async function syncIfNeverSynced(accountId: AccountId): Promise<string | null> {
  const hasAny = (await (await metricsCollection()).countDocuments({ accountId }, { limit: 1 })) > 0;
  if (hasAny) return null;
  const recent = firstSyncs.get(accountId);
  if (recent && Date.now() - recent.at < FIRST_SYNC_RETRY_MS) return recent.result;
  const result = syncAccountMetrics(accountId).then(
    () => null,
    (err: unknown) => errorMessage(err),
  );
  firstSyncs.set(accountId, { at: Date.now(), result });
  return result;
}

async function loadAccountSeries(account: AccountRef, mode: PlatformMode, current: Period, previous: Period): Promise<AccountSeries> {
  let rows: DailyMetric[] = [];
  let error: string | null = null;
  if (!mode.liveData) {
    rows = demoSeries(account, previous.since, current.until);
  } else {
    try {
      rows = await readStored(account, previous.since, current.until);
      if (rows.length === 0) {
        error = await syncIfNeverSynced(account.id);
        if (!error) rows = await readStored(account, previous.since, current.until);
      }
    } catch (err) {
      console.error(`[analytics] could not load metrics for ${account.id}`, err);
      error = errorMessage(err);
    }
  }

  const cur = fillDays(account, rows, current.since, current.until);
  const prev = fillDays(account, rows, previous.since, previous.until);
  return {
    account,
    source: sourceInfo(mode),
    current: cur,
    previous: prev,
    summary: summarize(toDayPoints(cur), toDayPoints(prev)),
    empty: mode.liveData && !error && !rows.some((r) => r.date >= current.since),
    error,
  };
}

function sumSeries(series: readonly AccountSeries[], current: Period, previous: Period) {
  const cur = combineDays(
    series.map((s) => s.current),
    daysBetween(current.since, current.until),
  );
  const prev = combineDays(
    series.map((s) => s.previous),
    daysBetween(previous.since, previous.until),
  );
  return { current: cur, previous: prev, summary: summarize(cur, prev) };
}

async function buildView(range: RangeDays, platforms: readonly Platform[], accountId: string | null | undefined): Promise<AnalyticsView> {
  const mode = await getWorkspaceMode();
  const { current, previous } = periodsFor(range);
  const accountOptions = platforms.flatMap((p) => mode.platforms[p].displayAccounts.map(toRef));
  // An unknown or out-of-scope account id falls back to every account.
  const account = accountId ? (accountOptions.find((a) => a.id === accountId) ?? null) : null;
  const targets = account ? [account] : accountOptions;

  const series = await Promise.all(targets.map((a) => loadAccountSeries(a, mode.platforms[a.platform], current, previous)));
  const groups: PlatformGroup[] = platforms
    .map((platform) => {
      const accounts = series.filter((s) => s.account.platform === platform);
      return { platform, source: sourceInfo(mode.platforms[platform]), accounts, ...sumSeries(accounts, current, previous) };
    })
    .filter((g) => g.accounts.length > 0);

  return {
    range,
    period: current,
    previousPeriod: previous,
    account,
    accountOptions,
    groups,
    ...sumSeries(series, current, previous),
    mix: dataMix(groups.map((g) => g.source)),
    livePlatforms: groups.filter((g) => g.source.live).map((g) => g.platform),
    demoPlatforms: groups.filter((g) => !g.source.live).map((g) => g.platform),
  };
}

/* ---------- Public API ---------- */

/** Every account added together, with each platform and account's own numbers. Optionally narrowed to one account. */
export const getOverview = cache(
  async (range: RangeDays, accountId: string | null = null): Promise<Overview> => buildView(range, PLATFORMS, accountId),
);

/** One platform's accounts added together (or one of them), for the range and the period before it. */
export const getPlatformAnalytics = cache(
  async (platform: Platform, range: RangeDays, accountId: string | null = null): Promise<PlatformAnalytics> => {
    const [view, mode] = await Promise.all([buildView(range, [platform], accountId), getWorkspaceMode()]);
    return { ...view, platform, source: sourceInfo(mode.platforms[platform]) };
  },
);

/** The report for every platform, one platform, or one account. */
export const getReport = cache(
  async (range: RangeDays, scope: Platform | "all", accountId: string | null = null): Promise<Report> => {
    const view = await buildView(range, scope === "all" ? PLATFORMS : [scope], accountId);
    return { ...view, scope, generatedAt: new Date().toISOString() };
  },
);

/* ---------- Top posts ---------- */

/**
 * Top posts are fetched live from the platform APIs, so they are kept in
 * memory for a while: page views shouldn't spend API quota (or, on X, money).
 */
const topPostsMemo = new Map<AccountId, { at: number; posts: TopPost[] }>();

function topPostsTtl(platform: Platform): number {
  return PLATFORM_INFO[platform].paidApi ? 6 * 3_600_000 : 15 * 60_000;
}

async function liveTopPosts(account: ConnectedAccountView): Promise<TopPost[]> {
  const hit = topPostsMemo.get(account.id);
  if (hit && Date.now() - hit.at < topPostsTtl(account.platform)) return hit.posts;
  const posts = await withAccount(account.id, (stored, adapter) => adapter.fetchTopPosts(stored, TOP_POSTS_LIMIT));
  const clean = posts.filter((p) => p && p.platform === account.platform).map((p) => ({ ...p, accountId: account.id }));
  topPostsMemo.set(account.id, { at: Date.now(), posts: clean });
  return clean;
}

/**
 * The best recent posts of every account in scope, ranked together.
 * Never throws: an account whose API fails is listed in `errors`.
 */
export const getTopPosts = cache(
  async (scope: Platform | "all" = "all", accountId: string | null = null): Promise<TopPostsResult> => {
    const mode = await getWorkspaceMode();
    const platforms = scope === "all" ? PLATFORMS : [scope];
    const all = platforms.flatMap((p) => mode.platforms[p].displayAccounts);
    const one = accountId ? all.find((a) => a.id === accountId) : undefined;
    const accounts = one ? [one] : all;

    const errors: TopPostsResult["errors"] = [];
    const demoAccounts: AccountId[] = [];
    const lists = await Promise.all(
      accounts.map(async (account) => {
        if (!mode.platforms[account.platform].liveData) {
          demoAccounts.push(account.id);
          return demoTopPosts(account, TOP_POSTS_LIMIT);
        }
        try {
          return await liveTopPosts(account);
        } catch (err) {
          console.error(`[analytics] could not load top posts for ${account.id}`, err);
          errors.push({ accountId: account.id, platform: account.platform, accountName: account.name, message: errorMessage(err) });
          return [];
        }
      }),
    );

    return {
      posts: rankTopPosts(lists.flat(), TOP_POSTS_LIMIT),
      demoAccounts,
      accountNames: Object.fromEntries(accounts.map((a) => [a.id, a.name])),
      errors,
    };
  },
);
