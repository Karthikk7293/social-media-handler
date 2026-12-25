import "server-only";
import { cache } from "react";
import { can } from "../auth/access";
import { requireViewer, scopeOf } from "../auth/viewer";
import { scopedId, type WorkspaceScope } from "../db/scope";
import { hasAccountMetrics, readAccountMetrics } from "../repositories/metrics";
import { getWorkspaceMode } from "./workspace-mode";
import { PLATFORM_INFO, PLATFORMS } from "../../lib/platforms/meta";
import { withAccount } from "../platforms/run";
import { daysBetween, periodsFor, type Period, type RangeDays } from "../../lib/range";
import type { AccountId, ConnectedAccountView, DailyMetric, Platform, TopPost, WorkspaceMode } from "../../lib/types";
import {
  combineDays,
  dataMix,
  demoFixHref,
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
import { syncAccountMetrics, syncErrorMessage } from "./analytics-sync";

/**
 * The analytics data access layer. Every number the dashboard, analytics and
 * reports pages (and the CSV export) show comes from here.
 *
 * Each public function checks who is asking itself (requireViewer), so a page
 * that forgets to can't leak data:
 * - a demo viewer (the app isn't set up, or a visitor trying the demo) gets
 *   sample numbers and never touches the database;
 * - a signed-in user gets their own workspace: stored rows from
 *   `metrics_daily` for accounts on platforms whose mode says liveData, demo
 *   numbers for the rest.
 * Results carry each platform's source so the UI can badge what is demo.
 *
 * The unit is the account (several per platform are allowed). Platform
 * numbers are the sum of that platform's accounts; overall numbers are the
 * sum of every account in the view.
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

/* ---------- Who is asking ---------- */

interface Context {
  /** The signed-in user's own workspace; null for a demo viewer (sample data only). */
  scope: WorkspaceScope | null;
  mode: WorkspaceMode;
  /** May open the Setup page (where Demo badges about keys point). */
  canSetup: boolean;
}

async function context(): Promise<Context> {
  const viewer = await requireViewer();
  const mode = await getWorkspaceMode();
  return {
    scope: viewer.kind === "user" ? scopeOf(viewer) : null,
    mode,
    canSetup: can(viewer, "setup:view"),
  };
}

/** Real numbers only for a signed-in user, on a platform whose mode says liveData. */
function isLive(ctx: Context, platform: Platform): boolean {
  return ctx.scope !== null && ctx.mode.platforms[platform].liveData;
}

function sourceInfo(ctx: Context, platform: Platform): SourceInfo {
  const mode = ctx.mode.platforms[platform];
  const live = isLive(ctx, platform);
  return {
    platform,
    live,
    state: mode.state,
    reason: live ? "" : mode.reason,
    href: demoFixHref(platform, mode.state, ctx.canSetup),
  };
}

/** The accounts this viewer may see: their own where live, demo accounts elsewhere. */
function viewerAccounts(ctx: Context, platforms: readonly Platform[]): ConnectedAccountView[] {
  return platforms.flatMap((p) => ctx.mode.platforms[p].displayAccounts);
}

function toRef(a: ConnectedAccountView): AccountRef {
  return { id: a.id, platform: a.platform, name: a.name, handle: a.handle, avatarUrl: a.avatarUrl, lastSyncedAt: a.lastSyncedAt };
}

/** Shown on the page: platform errors as they are, anything else as a general line (details go to the log). */
function readErrorMessage(err: unknown): string {
  const message = syncErrorMessage(err);
  return message.length > 240 ? `${message.slice(0, 237)}...` : message;
}

/** Module-level caches are shared by every workspace on the server, so their keys carry the workspace. */
function cacheKey(scope: WorkspaceScope, accountId: AccountId): string {
  return scopedId(scope, accountId);
}

/** Keeps a module-level Map from growing without bound: drops stale entries, then the oldest. */
function prune<V extends { at: number }>(map: Map<string, V>, maxAgeMs: number, maxSize = 500): void {
  if (map.size <= maxSize) return;
  const now = Date.now();
  for (const [key, value] of map) if (now - value.at >= maxAgeMs) map.delete(key);
  for (const key of map.keys()) {
    if (map.size <= maxSize) break;
    map.delete(key);
  }
}

/**
 * Forgets what this server instance keeps in memory for one account, or for
 * the whole workspace: call it after disconnecting an account or deleting a
 * workspace.
 */
export function clearAnalyticsCache(scope: WorkspaceScope, accountId?: AccountId): void {
  const prefix = accountId ? cacheKey(scope, accountId) : scopedId(scope, "");
  for (const map of [firstSyncs, topPostsMemo]) {
    for (const key of map.keys()) {
      if (accountId ? key === prefix : key.startsWith(prefix)) map.delete(key);
    }
  }
}

/* ---------- Live rows ---------- */

/**
 * A newly connected account has no rows until it is synced, so its first
 * view syncs it once. Concurrent views share one sync, and a failed or empty
 * attempt isn't retried for a while.
 */
const FIRST_SYNC_RETRY_MS = 10 * 60_000;
const firstSyncs = new Map<string, { at: number; result: Promise<string | null> }>();

async function syncIfNeverSynced(scope: WorkspaceScope, accountId: AccountId): Promise<string | null> {
  if (await hasAccountMetrics(scope, accountId)) return null;
  const key = cacheKey(scope, accountId);
  const recent = firstSyncs.get(key);
  if (recent && Date.now() - recent.at < FIRST_SYNC_RETRY_MS) return recent.result;
  const result = syncAccountMetrics(scope, accountId).then(
    () => null,
    (err: unknown) => readErrorMessage(err),
  );
  firstSyncs.set(key, { at: Date.now(), result });
  prune(firstSyncs, FIRST_SYNC_RETRY_MS);
  return result;
}

async function loadAccountSeries(ctx: Context, account: AccountRef, current: Period, previous: Period): Promise<AccountSeries> {
  const live = isLive(ctx, account.platform);
  let rows: DailyMetric[] = [];
  let error: string | null = null;
  if (!live || !ctx.scope) {
    rows = demoSeries(account, previous.since, current.until);
  } else {
    const scope = ctx.scope;
    try {
      rows = await readAccountMetrics(scope, account.id, previous.since, current.until);
      if (rows.length === 0) {
        error = await syncIfNeverSynced(scope, account.id);
        if (!error) rows = await readAccountMetrics(scope, account.id, previous.since, current.until);
      }
    } catch (err) {
      console.error(`[analytics] could not load metrics for ${account.id}`, err);
      error = readErrorMessage(err);
    }
  }

  const cur = fillDays(account, rows, current.since, current.until);
  const prev = fillDays(account, rows, previous.since, previous.until);
  return {
    account,
    source: sourceInfo(ctx, account.platform),
    current: cur,
    previous: prev,
    summary: summarize(toDayPoints(cur), toDayPoints(prev)),
    empty: live && !error && !rows.some((r) => r.date >= current.since),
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

async function buildView(ctx: Context, range: RangeDays, platforms: readonly Platform[], accountId: string | null | undefined): Promise<AnalyticsView> {
  const { current, previous } = periodsFor(range);
  const accountOptions = viewerAccounts(ctx, platforms).map(toRef);
  // The account filter comes from the URL: only this viewer's own accounts
  // match. An unknown id (or one from another workspace) falls back to every account.
  const account = accountId ? (accountOptions.find((a) => a.id === accountId) ?? null) : null;
  const targets = account ? [account] : accountOptions;

  const series = await Promise.all(targets.map((a) => loadAccountSeries(ctx, a, current, previous)));
  const groups: PlatformGroup[] = platforms
    .map((platform) => {
      const accounts = series.filter((s) => s.account.platform === platform);
      return { platform, source: sourceInfo(ctx, platform), accounts, ...sumSeries(accounts, current, previous) };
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
export const getOverview = cache(async (range: RangeDays, accountId: string | null = null): Promise<Overview> => {
  const ctx = await context();
  return buildView(ctx, range, PLATFORMS, accountId);
});

/** One platform's accounts added together (or one of them), for the range and the period before it. */
export const getPlatformAnalytics = cache(
  async (platform: Platform, range: RangeDays, accountId: string | null = null): Promise<PlatformAnalytics> => {
    const ctx = await context();
    const view = await buildView(ctx, range, [platform], accountId);
    return { ...view, platform, source: sourceInfo(ctx, platform) };
  },
);

/** The report for every platform, one platform, or one account. */
export const getReport = cache(
  async (range: RangeDays, scope: Platform | "all", accountId: string | null = null): Promise<Report> => {
    const ctx = await context();
    const view = await buildView(ctx, range, scope === "all" ? PLATFORMS : [scope], accountId);
    return { ...view, scope, generatedAt: new Date().toISOString() };
  },
);

/* ---------- Top posts ---------- */

/**
 * Top posts are fetched live from the platform APIs, so they are kept in
 * memory for a while: page views shouldn't spend API quota (or, on X, money).
 * Keyed by workspace and account.
 */
const topPostsMemo = new Map<string, { at: number; posts: TopPost[] }>();
const TOP_POSTS_MAX_TTL = 6 * 3_600_000;

function topPostsTtl(platform: Platform): number {
  return PLATFORM_INFO[platform].paidApi ? TOP_POSTS_MAX_TTL : 15 * 60_000;
}

async function liveTopPosts(scope: WorkspaceScope, account: ConnectedAccountView): Promise<TopPost[]> {
  const key = cacheKey(scope, account.id);
  const hit = topPostsMemo.get(key);
  if (hit && Date.now() - hit.at < topPostsTtl(account.platform)) return hit.posts;
  const posts = await withAccount(scope, account.id, (stored, adapter) => adapter.fetchTopPosts(stored, TOP_POSTS_LIMIT));
  const clean = posts.filter((p) => p && p.platform === account.platform).map((p) => ({ ...p, accountId: account.id }));
  topPostsMemo.delete(key);
  topPostsMemo.set(key, { at: Date.now(), posts: clean });
  prune(topPostsMemo, TOP_POSTS_MAX_TTL);
  return clean;
}

/**
 * The best recent posts of every account in scope, ranked together.
 * Never throws: an account whose API fails is listed in `errors`.
 */
export const getTopPosts = cache(
  async (platform: Platform | "all" = "all", accountId: string | null = null): Promise<TopPostsResult> => {
    const ctx = await context();
    const all = viewerAccounts(ctx, platform === "all" ? PLATFORMS : [platform]);
    // As in buildView: an id that isn't one of this viewer's accounts means every account.
    const one = accountId ? all.find((a) => a.id === accountId) : undefined;
    const accounts = one ? [one] : all;

    const errors: TopPostsResult["errors"] = [];
    const demoAccounts: AccountId[] = [];
    const lists = await Promise.all(
      accounts.map(async (account) => {
        if (!isLive(ctx, account.platform) || !ctx.scope) {
          demoAccounts.push(account.id);
          return demoTopPosts(account, TOP_POSTS_LIMIT);
        }
        try {
          return await liveTopPosts(ctx.scope, account);
        } catch (err) {
          console.error(`[analytics] could not load top posts for ${account.id}`, err);
          errors.push({ accountId: account.id, platform: account.platform, accountName: account.name, message: readErrorMessage(err) });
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
