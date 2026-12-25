/**
 * Pure analytics math and the view-model types the analytics pages render.
 * No server-only, next/* or @/ imports: tests import this file directly.
 */
import type { AccountId, DailyMetric, DateKey, Platform, PlatformState, TopPost } from "../types.ts";
import { percentChange } from "../format.ts";
import { daysBetween, type Period, type RangeDays } from "../range.ts";

/* ---------- View models ---------- */

/** One day of numbers, for one account or several added together. */
export type DayPoint = Omit<DailyMetric, "platform" | "accountId">;

/** Where one platform's numbers come from right now. Safe to send to the client. */
export interface SourceInfo {
  platform: Platform;
  live: boolean;
  state: PlatformState;
  /** Plain-language reason for the Demo badge; empty when live. */
  reason: string;
  /** Where the Demo badge links to: the next step towards live numbers for this viewer. */
  href: string;
}

/** An account as the analytics pages show it (no tokens). */
export interface AccountRef {
  id: AccountId;
  platform: Platform;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  lastSyncedAt: string | null;
}

export interface MetricTotals {
  views: number;
  /** Null when no day in the period reported reach. */
  reach: number | null;
  engagements: number;
  likes: number;
  comments: number;
  shares: number;
  postsPublished: number;
  /** engagements / views; null when there were no views. */
  engagementRate: number | null;
  /** Last known follower count before the period, else the first one in it. */
  followersStart: number | null;
  /** Last known follower count in the period. */
  followersEnd: number | null;
  followersChange: number | null;
}

export interface MetricChanges {
  /** Relative changes vs the previous period (0.12 = +12%); null when there's no base. */
  views: number | null;
  reach: number | null;
  engagements: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  postsPublished: number | null;
  /** Percentage-point difference of the rate (0.004 = +0.4 pts). */
  engagementRate: number | null;
  /** Follower growth over the current period, relative to its start. */
  followers: number | null;
}

export interface PeriodSummary {
  totals: MetricTotals;
  previousTotals: MetricTotals;
  changes: MetricChanges;
}

export type DataMix = "live" | "demo" | "mixed";

/* ---------- Series ---------- */

function emptyDay(date: DateKey): DayPoint {
  return { date, followers: null, views: 0, reach: null, engagements: 0, likes: 0, comments: 0, shares: 0, postsPublished: 0 };
}

/**
 * One entry per day from `since` to `until` for one account. Days without a
 * row count as zero activity with an unknown follower count (charts bridge the gap).
 */
export function fillDays(
  account: { id: AccountId; platform: Platform },
  series: readonly DailyMetric[],
  since: DateKey,
  until: DateKey,
): DailyMetric[] {
  const byDate = new Map(series.filter((m) => m.accountId === account.id).map((m) => [m.date, m]));
  return daysBetween(since, until).map(
    (date) => byDate.get(date) ?? { platform: account.platform, accountId: account.id, ...emptyDay(date) },
  );
}

/** Strips the platform so one platform's series and the combined series share a shape. */
export function toDayPoints(series: readonly DailyMetric[]): DayPoint[] {
  return series.map((m) => ({
    date: m.date,
    followers: m.followers,
    views: m.views,
    reach: m.reach,
    engagements: m.engagements,
    likes: m.likes,
    comments: m.comments,
    shares: m.shares,
    postsPublished: m.postsPublished,
  }));
}

/**
 * Adds several accounts' series day by day. Follower counts are carried
 * forward over missing days (and back-filled before the first known one) so
 * an account with a gap doesn't make the combined total dip.
 */
export function combineDays(seriesList: readonly (readonly DailyMetric[])[], days: readonly DateKey[]): DayPoint[] {
  const indexed = seriesList.map((series) => new Map(series.map((m) => [m.date, m])));
  const followerTracks = indexed.map((byDate) => {
    const values = days.map((d) => byDate.get(d)?.followers ?? null);
    const firstKnown = values.find((v) => v !== null) ?? null;
    let last = firstKnown;
    return values.map((v) => {
      if (v !== null) last = v;
      return last;
    });
  });

  return days.map((date, i) => {
    const day = emptyDay(date);
    let followers: number | null = null;
    indexed.forEach((byDate, p) => {
      const m = byDate.get(date);
      const f = followerTracks[p][i];
      if (f !== null) followers = (followers ?? 0) + f;
      if (!m) return;
      day.views += m.views;
      day.engagements += m.engagements;
      day.likes += m.likes;
      day.comments += m.comments;
      day.shares += m.shares;
      day.postsPublished += m.postsPublished;
      if (m.reach !== null) day.reach = (day.reach ?? 0) + m.reach;
    });
    day.followers = followers;
    return day;
  });
}

/* ---------- Totals and deltas ---------- */

export function engagementRate(engagements: number, views: number): number | null {
  return views > 0 ? engagements / views : null;
}

function lastKnownFollowers(series: readonly DayPoint[]): number | null {
  for (let i = series.length - 1; i >= 0; i--) {
    const f = series[i].followers;
    if (f !== null) return f;
  }
  return null;
}

function firstKnownFollowers(series: readonly DayPoint[]): number | null {
  for (const day of series) if (day.followers !== null) return day.followers;
  return null;
}

/**
 * Sums a period. `followersBefore` is the follower count at the end of the
 * period before it, so "follower change" covers the whole period.
 */
export function sumTotals(series: readonly DayPoint[], followersBefore: number | null = null): MetricTotals {
  let views = 0;
  let engagements = 0;
  let likes = 0;
  let comments = 0;
  let shares = 0;
  let postsPublished = 0;
  let reach: number | null = null;
  for (const d of series) {
    views += d.views;
    engagements += d.engagements;
    likes += d.likes;
    comments += d.comments;
    shares += d.shares;
    postsPublished += d.postsPublished;
    if (d.reach !== null) reach = (reach ?? 0) + d.reach;
  }
  const followersEnd = lastKnownFollowers(series);
  const followersStart = followersBefore ?? firstKnownFollowers(series);
  return {
    views,
    reach,
    engagements,
    likes,
    comments,
    shares,
    postsPublished,
    engagementRate: engagementRate(engagements, views),
    followersStart,
    followersEnd,
    followersChange: followersEnd !== null && followersStart !== null ? followersEnd - followersStart : null,
  };
}

function relative(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null;
  return percentChange(current, previous);
}

export function compareTotals(current: MetricTotals, previous: MetricTotals): MetricChanges {
  return {
    views: relative(current.views, previous.views),
    reach: relative(current.reach, previous.reach),
    engagements: relative(current.engagements, previous.engagements),
    likes: relative(current.likes, previous.likes),
    comments: relative(current.comments, previous.comments),
    shares: relative(current.shares, previous.shares),
    postsPublished: relative(current.postsPublished, previous.postsPublished),
    engagementRate:
      current.engagementRate !== null && previous.engagementRate !== null ? current.engagementRate - previous.engagementRate : null,
    followers: relative(current.followersEnd, current.followersStart),
  };
}

/** Totals for both periods and the change between them. */
export function summarize(current: readonly DayPoint[], previous: readonly DayPoint[]): PeriodSummary {
  const previousTotals = sumTotals(previous);
  const totals = sumTotals(current, previousTotals.followersEnd);
  return { totals, previousTotals, changes: compareTotals(totals, previousTotals) };
}

/**
 * Where a Demo badge sends this viewer. `canSetup` says whether they may open
 * the Setup page (admins, and everyone before the app is configured); a
 * visitor trying the demo signs in instead, and a member who can't add keys
 * goes to Accounts.
 */
export function demoFixHref(platform: Platform, state: PlatformState, canSetup: boolean): string {
  switch (state) {
    case "not-connected":
      return "/accounts?connect=1";
    case "demo":
      return canSetup ? "/setup" : "/login";
    case "needs-app-keys":
    case "connected":
      // Missing app keys, or X with paid reads switched off: both are set on the Setup page.
      return canSetup ? `/setup#${platform}` : "/accounts";
  }
}

export function dataMix(sources: readonly Pick<SourceInfo, "live">[]): DataMix {
  const live = sources.filter((s) => s.live).length;
  if (live === 0) return "demo";
  return live === sources.length ? "live" : "mixed";
}

/* ---------- Chart helpers ---------- */

export type SeriesMetric = "followers" | "views" | "engagements" | "reach" | "likes" | "comments" | "shares" | "postsPublished";

export interface ChartPoint {
  date: DateKey;
  value: number | null;
}

export function pointsFor(series: readonly DayPoint[], metric: SeriesMetric): ChartPoint[] {
  return series.map((d) => ({ date: d.date, value: d[metric] }));
}

/**
 * Shrinks a series to at most `buckets` values for a sparkline. Flows are
 * summed per bucket; levels (followers) keep the bucket's last known value.
 */
export function bucketize(values: readonly (number | null)[], buckets: number, mode: "sum" | "last"): (number | null)[] {
  if (values.length <= buckets) return [...values];
  const out: (number | null)[] = [];
  for (let b = 0; b < buckets; b++) {
    const slice = values.slice(Math.floor((b * values.length) / buckets), Math.floor(((b + 1) * values.length) / buckets));
    if (mode === "sum") {
      const known = slice.filter((v): v is number => v !== null);
      out.push(known.length ? known.reduce((a, v) => a + v, 0) : null);
    } else {
      out.push([...slice].reverse().find((v) => v !== null) ?? null);
    }
  }
  return out;
}

/* ---------- Top posts ---------- */

export function postEngagement(post: TopPost): number {
  return post.likes + post.comments + (post.shares ?? 0);
}

/** Highest engagement first; ties go to the newer post. */
export function rankTopPosts(posts: readonly TopPost[], limit: number): TopPost[] {
  return [...posts]
    .sort((a, b) => postEngagement(b) - postEngagement(a) || b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, limit);
}

/* ---------- CSV ---------- */

export type CsvCell = string | number | boolean | null | undefined;

/**
 * Characters that make a spreadsheet treat a text cell as a formula (OWASP's
 * list, with the full-width forms some spreadsheets also accept).
 */
const FORMULA_START = /^[=+\-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20]/;

/**
 * One CSV field. Text that a spreadsheet would run as a formula gets a leading
 * apostrophe; numbers are written as numbers (a negative change stays numeric).
 */
export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let text = String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** RFC 4180 CSV: comma separated, CRLF line endings, quoted where needed. */
export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export const REPORT_CSV_HEADER = [
  "date",
  "platform",
  "account_id",
  "account_name",
  "followers",
  "views",
  "reach",
  "engagements",
  "likes",
  "comments",
  "shares",
  "posts_published",
  "engagement_rate",
  "data_source",
] as const;

export interface ReportSection {
  platform: Platform;
  accountId: AccountId;
  accountName: string;
  live: boolean;
  series: readonly DailyMetric[];
}

/** One row per account per day: the shape that pivots cleanly in a spreadsheet. */
export function reportCsv(sections: readonly ReportSection[]): string {
  const rows: CsvCell[][] = [[...REPORT_CSV_HEADER]];
  const byDate = new Map<DateKey, CsvCell[][]>();
  for (const section of sections) {
    for (const d of section.series) {
      const rate = engagementRate(d.engagements, d.views);
      const row: CsvCell[] = [
        d.date,
        section.platform,
        section.accountId,
        section.accountName,
        d.followers,
        d.views,
        d.reach,
        d.engagements,
        d.likes,
        d.comments,
        d.shares,
        d.postsPublished,
        rate === null ? null : Math.round(rate * 10_000) / 10_000,
        section.live ? "live" : "demo",
      ];
      const list = byDate.get(d.date) ?? [];
      list.push(row);
      byDate.set(d.date, list);
    }
  }
  for (const date of [...byDate.keys()].sort()) rows.push(...(byDate.get(date) ?? []));
  return toCsv(rows);
}

/** A safe file-name part: lowercase letters, digits and dashes. */
function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "account"
  );
}

export function reportFilename(scope: Platform | "all", period: Period, demo: boolean, accountName?: string | null): string {
  const who = accountName ? `${scope}-${slug(accountName)}` : scope;
  return `social-report-${who}-${period.since}-to-${period.until}${demo ? "-demo" : ""}.csv`;
}

/** "previous 30 days", for delta captions. */
export function comparisonLabel(range: RangeDays): string {
  return `vs previous ${range} days`;
}
