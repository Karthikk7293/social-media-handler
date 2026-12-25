/*
 * Sample analytics for the "Measure" stop of the interactive demo, and the geometry
 * of its chart. Pure and deterministic (no Math.random, no clock), so the server and the browser
 * render the same numbers. Only a type import, so the tests can load it with Node.
 */

import type { Platform } from "./platforms";

export type Scope = "all" | Platform;
export type Period = 7 | 30 | 90;

export const SCOPES: readonly Scope[] = ["all", "instagram", "facebook", "youtube", "x"];
export const PERIODS: readonly Period[] = [7, 30, 90];

const PLATFORM_KEYS: readonly Platform[] = ["instagram", "facebook", "youtube", "x"];

/* ------------------------------------------------------------------------------------------ */
/* Dates: a fixed, fictional window that ends on "Mar 22", with no year.                       */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Mar 22 as a day of a 365-day year, counted from 0 (Jan 1). */
const END_DAY_OF_YEAR = 31 + 28 + 21;
/** The window ends on a Sunday (Monday is 0). */
const END_WEEKDAY = 6;

/** "Mar 22" for 0 days ago, "Mar 21" for 1, … wrapping back through the year as far as needed. */
export function dayLabel(daysAgo: number): string {
  let day = (((END_DAY_OF_YEAR - daysAgo) % 365) + 365) % 365;
  let month = 0;
  while (day >= MONTH_DAYS[month]) {
    day -= MONTH_DAYS[month];
    month += 1;
  }
  return `${MONTHS[month]} ${day + 1}`;
}

/* ------------------------------------------------------------------------------------------ */
/* The sample workspace: one model per platform. "All" is always the sum.                      */

interface Spike {
  /** Days before the end of the window. */
  daysAgo: number;
  /** Extra share of views on that day, fading over the next days. */
  lift: number;
  fade: number;
}

interface Model {
  seed: number;
  accounts: number;
  /** Views per day at the end of the window, before the weekly rhythm and the wobble. */
  views: number;
  /** Daily growth of views (negative: slowly losing reach). */
  viewGrowth: number;
  weekly: number;
  peakWeekday: number;
  /** Followers at the end of the window and their daily growth. */
  followers: number;
  followerGrowth: number;
  /** Engagement rate at the end of the window, and how much it rose per day. */
  rate: number;
  rateDrift: number;
  spikes: readonly Spike[];
}

const MODELS: Record<Platform, Model> = {
  // Two accounts: the shop and its workshop.
  instagram: {
    seed: 3,
    accounts: 2,
    views: 13_400,
    viewGrowth: 0.004,
    weekly: 0.12,
    peakWeekday: 6,
    followers: 21_640,
    followerGrowth: 0.0029,
    rate: 0.046,
    rateDrift: 0.0012,
    spikes: [{ daysAgo: 12, lift: 0.55, fade: 1.8 }],
  },
  facebook: {
    seed: 7,
    accounts: 1,
    views: 4_300,
    viewGrowth: 0.001,
    weekly: 0.08,
    peakWeekday: 2,
    followers: 9_712,
    followerGrowth: 0.0007,
    rate: 0.024,
    rateDrift: -0.0004,
    spikes: [{ daysAgo: 58, lift: 0.35, fade: 2.2 }],
  },
  youtube: {
    seed: 11,
    accounts: 1,
    views: 4_900,
    viewGrowth: 0.0045,
    weekly: 0.14,
    peakWeekday: 5,
    followers: 4_288,
    followerGrowth: 0.0036,
    rate: 0.052,
    rateDrift: 0.0008,
    spikes: [{ daysAgo: 38, lift: 0.7, fade: 2.6 }],
  },
  x: {
    seed: 17,
    accounts: 1,
    views: 1_700,
    viewGrowth: -0.0015,
    weekly: 0.1,
    peakWeekday: 1,
    followers: 2_581,
    followerGrowth: -0.0005,
    rate: 0.021,
    rateDrift: -0.001,
    spikes: [],
  },
};

function platformsIn(scope: Scope): readonly Platform[] {
  return scope === "all" ? PLATFORM_KEYS : [scope];
}

/** Connected accounts behind a scope. */
export function accountsIn(scope: Scope): number {
  return platformsIn(scope).reduce((sum, platform) => sum + MODELS[platform].accounts, 0);
}

/** A stable pseudo-random number in [0, 1) for a seed and a day. */
function hash01(seed: number, day: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(day + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

function spikeOn(model: Model, daysAgo: number): number {
  return model.spikes.reduce(
    (sum, spike) => (daysAgo <= spike.daysAgo ? sum + spike.lift * Math.exp(-(spike.daysAgo - daysAgo) / spike.fade) : sum),
    0,
  );
}

interface Day {
  views: number;
  engagements: number;
}

function platformDay(platform: Platform, daysAgo: number): Day {
  const model = MODELS[platform];
  const weekday = (((END_WEEKDAY - daysAgo) % 7) + 7) % 7;
  const weekly = 1 + model.weekly * Math.cos((2 * Math.PI * (weekday - model.peakWeekday)) / 7);
  const wobble =
    1 +
    0.045 * Math.sin(0.83 * daysAgo + model.seed) +
    0.035 * Math.sin(0.29 * daysAgo + 2.3 * model.seed) +
    0.06 * (hash01(model.seed, daysAgo) - 0.5);
  const spike = spikeOn(model, daysAgo);
  const views = Math.round(model.views * Math.exp(-model.viewGrowth * daysAgo) * weekly * wobble * (1 + spike));
  // A viral post also gets more likes and comments per view.
  const rate =
    model.rate * (1 - model.rateDrift * daysAgo) * (1 + 0.12 * (hash01(model.seed + 101, daysAgo) - 0.5)) * (1 + 0.25 * spike);
  return { views, engagements: Math.round(views * rate) };
}

/** Views and engagements on one day, for one platform or all of them added together. */
export function dayOf(scope: Scope, daysAgo: number): Day {
  return platformsIn(scope).reduce(
    (sum, platform) => {
      const day = platformDay(platform, daysAgo);
      return { views: sum.views + day.views, engagements: sum.engagements + day.engagements };
    },
    { views: 0, engagements: 0 },
  );
}

/** Followers at the end of a day. */
export function followersOn(scope: Scope, daysAgo: number): number {
  return platformsIn(scope).reduce((sum, platform) => {
    const model = MODELS[platform];
    return sum + Math.round(model.followers * Math.exp(-model.followerGrowth * daysAgo));
  }, 0);
}

/* ------------------------------------------------------------------------------------------ */
/* What the demo shows for a selection.                                                        */

export interface DayPoint {
  daysAgo: number;
  label: string;
  value: number;
  /** The same day of the previous period, `period` days earlier. */
  previous: number;
  previousLabel: string;
}

export interface Summary {
  followers: number;
  /** Relative change against `period` days ago (0.094 is +9.4%). */
  followersChange: number;
  views: number;
  /** Relative change against the previous period. */
  viewsChange: number;
  /** Engagements per view in the period (0.042 is 4.2%). */
  rate: number;
  /** Change against the previous period, in percentage points. */
  rateChange: number;
}

const seriesCache = new Map<string, readonly DayPoint[]>();
const summaryCache = new Map<string, Summary>();

/** Views per day for the selection, oldest first. */
export function seriesFor(scope: Scope, period: Period): readonly DayPoint[] {
  const key = `${scope}-${period}`;
  const cached = seriesCache.get(key);
  if (cached) return cached;
  const series: DayPoint[] = [];
  for (let daysAgo = period - 1; daysAgo >= 0; daysAgo -= 1) {
    series.push({
      daysAgo,
      label: dayLabel(daysAgo),
      value: dayOf(scope, daysAgo).views,
      previous: dayOf(scope, daysAgo + period).views,
      previousLabel: dayLabel(daysAgo + period),
    });
  }
  seriesCache.set(key, series);
  return series;
}

/** The three headline numbers for the selection, each against the previous period. */
export function summaryFor(scope: Scope, period: Period): Summary {
  const key = `${scope}-${period}`;
  const cached = summaryCache.get(key);
  if (cached) return cached;
  const total = (from: number) => {
    let views = 0;
    let engagements = 0;
    for (let daysAgo = from; daysAgo < from + period; daysAgo += 1) {
      const day = dayOf(scope, daysAgo);
      views += day.views;
      engagements += day.engagements;
    }
    return { views, rate: engagements / views };
  };
  const now = total(0);
  const before = total(period);
  const followers = followersOn(scope, 0);
  const summary: Summary = {
    followers,
    followersChange: followers / followersOn(scope, period) - 1,
    views: now.views,
    viewsChange: now.views / before.views - 1,
    rate: now.rate,
    rateChange: (now.rate - before.rate) * 100,
  };
  summaryCache.set(key, summary);
  return summary;
}

/* ------------------------------------------------------------------------------------------ */
/* Formatting.                                                                                 */

const MINUS = "\u2212";

/** 24318 → "24,318". */
export function formatCount(value: number): string {
  const rounded = Math.round(value);
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return rounded < 0 ? `${MINUS}${digits}` : digits;
}

/** 940 → "940", 38221 → "38.2K", 621300 → "621.3K", 1843000 → "1.84M". */
export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs < 1_000) return formatCount(value);
  if (abs < 999_950) return `${(value / 1_000).toFixed(1)}K`;
  return `${(value / 1_000_000).toFixed(2)}M`;
}

/** 0.0423 → "4.2%". */
export function formatRate(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

export type Direction = "up" | "down" | "flat";

export interface Change {
  direction: Direction;
  /** "+9.4%", "−1.2%", "0.0%", "+0.3 pts". */
  text: string;
  /** The same in words, for screen readers: "up 9.4%". */
  words: string;
}

function signed(value: number, unit: string, unitWords: string): Change {
  const rounded = Number(value.toFixed(1));
  const abs = Math.abs(rounded).toFixed(1);
  if (rounded === 0) return { direction: "flat", text: `${abs}${unit}`, words: "no change" };
  return rounded > 0
    ? { direction: "up", text: `+${abs}${unit}`, words: `up ${abs}${unitWords}` }
    : { direction: "down", text: `${MINUS}${abs}${unit}`, words: `down ${abs}${unitWords}` };
}

/** A relative change: 0.094 → "+9.4%". */
export function percentChange(ratio: number): Change {
  return signed(ratio * 100, "%", "%");
}

/** A change in percentage points: 0.31 → "+0.3 pts". */
export function pointChange(points: number): Change {
  return signed(points, " pts", " percentage points");
}

/* ------------------------------------------------------------------------------------------ */
/* Chart geometry, in pixels.                                                                  */

export interface Point {
  x: number;
  y: number;
}

/** A y-axis from 0 in 1 to `maxIntervals` round steps, with a little air above `max`. */
export function niceScale(max: number, maxIntervals = 4): { max: number; ticks: number[] } {
  const target = Math.max(max, 1) * 1.06;
  const magnitude = 10 ** Math.floor(Math.log10(target / maxIntervals));
  for (const factor of [1, 2, 2.5, 5, 10, 20, 25, 50]) {
    const step = factor * magnitude;
    const intervals = Math.ceil(target / step);
    if (intervals <= maxIntervals) {
      return { max: intervals * step, ticks: Array.from({ length: intervals + 1 }, (_, index) => index * step) };
    }
  }
  return { max: target, ticks: [0, target] };
}

/** Tick text: compact once the axis reaches 10,000 ("20K"), in full below it ("1,500"). */
export function formatTick(value: number, axisMax: number): string {
  if (value === 0) return "0";
  if (axisMax >= 10_000) return `${Number((value / 1_000).toFixed(1))}K`;
  return formatCount(value);
}

function round1(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return String(rounded === 0 ? 0 : rounded);
}

/**
 * Tangents for a monotone cubic through the points (the Fritsch–Carlson method, as in d3's
 * curveMonotoneX): smooth, and never overshooting a day's value.
 */
function tangents(points: readonly Point[]): number[] {
  const n = points.length;
  const secants: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const dx = points[i + 1].x - points[i].x;
    secants.push(dx === 0 ? 0 : (points[i + 1].y - points[i].y) / dx);
  }
  const result = new Array<number>(n).fill(0);
  if (n === 2) return [secants[0], secants[0]];
  for (let i = 1; i < n - 1; i += 1) {
    const s0 = secants[i - 1];
    const s1 = secants[i];
    const h0 = points[i].x - points[i - 1].x;
    const h1 = points[i + 1].x - points[i].x;
    const p = (s0 * h1 + s1 * h0) / (h0 + h1 || 1);
    result[i] = (Math.sign(s0) + Math.sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0;
  }
  result[0] = (3 * secants[0] - result[1]) / 2;
  result[n - 1] = (3 * secants[n - 2] - result[n - 2]) / 2;
  return result;
}

/** A smooth SVG path through the points. */
export function linePath(points: readonly Point[]): string {
  if (points.length === 0) return "";
  const first = points[0];
  let d = `M${round1(first.x)},${round1(first.y)}`;
  if (points.length === 1) return d;
  const slopes = tangents(points);
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const third = (b.x - a.x) / 3;
    d += `C${round1(a.x + third)},${round1(a.y + third * slopes[i])} ${round1(b.x - third)},${round1(
      b.y - third * slopes[i + 1],
    )} ${round1(b.x)},${round1(b.y)}`;
  }
  return d;
}

/** The line closed down to the baseline, for the soft fill under it. */
export function areaPath(points: readonly Point[], baseY: number): string {
  if (points.length === 0) return "";
  const first = points[0];
  const last = points[points.length - 1];
  return `${linePath(points)}L${round1(last.x)},${round1(baseY)}L${round1(first.x)},${round1(baseY)}Z`;
}

/** Room each date label needs, label and gap. */
const DATE_SPACING = 64;
const DATE_STEPS = [1, 2, 7, 14, 21, 30, 45, 90];

/** Which days get a date label: always the last day, then every `step` days back. */
export function dateTickIndexes(count: number, plotWidth: number): number[] {
  if (count <= 1) return count === 1 ? [0] : [];
  const perDay = plotWidth / (count - 1);
  const step = DATE_STEPS.find((candidate) => candidate * perDay >= DATE_SPACING) ?? count;
  const indexes: number[] = [];
  for (let index = count - 1; index >= 0; index -= step) indexes.unshift(index);
  return indexes;
}

/** The chart is shorter when the demo is narrow. */
export function chartHeight(width: number): number {
  return width < 420 ? 184 : 220;
}

export interface Geometry {
  width: number;
  height: number;
  /** The plot box, in pixels from the SVG's top left. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  points: Point[];
  line: string;
  area: string;
  ticks: { value: number; y: number; label: string }[];
  dates: { index: number; x: number; anchor: "start" | "middle" | "end" }[];
}

/** Lays out one series of daily values in a `width` × `height` SVG. */
export function layoutChart(values: readonly number[], width: number, height: number): Geometry {
  const scale = niceScale(Math.max(0, ...values));
  const labels = scale.ticks.map((value) => formatTick(value, scale.max));
  const longest = Math.max(...labels.map((label) => label.length));
  const left = Math.ceil(14 + longest * 6.6);
  const right = width - 10;
  const top = 14;
  const bottom = height - 28;
  const plotWidth = Math.max(1, right - left);
  const count = values.length;
  const xAt = (index: number) => (count <= 1 ? left + plotWidth / 2 : left + (index * plotWidth) / (count - 1));
  const yAt = (value: number) => bottom - (value / scale.max) * (bottom - top);
  const points = values.map((value, index) => ({ x: xAt(index), y: yAt(value) }));
  return {
    width,
    height,
    left,
    right,
    top,
    bottom,
    points,
    line: linePath(points),
    area: areaPath(points, bottom),
    // Whole pixels plus a half, so the 1px grid lines stay crisp.
    ticks: scale.ticks.map((value, index) => ({ value, y: Math.round(yAt(value)) + 0.5, label: labels[index] })),
    dates: dateTickIndexes(count, plotWidth).map((index) => {
      const x = xAt(index);
      const anchor = index === count - 1 ? "end" : x - left < 22 ? "start" : "middle";
      return { index, x, anchor };
    }),
  };
}

/** The day nearest to a horizontal position in the SVG. */
export function nearestIndex(x: number, geometry: Pick<Geometry, "left" | "right" | "points">): number {
  const count = geometry.points.length;
  if (count <= 1) return 0;
  const ratio = (x - geometry.left) / Math.max(1, geometry.right - geometry.left);
  return Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1))));
}
