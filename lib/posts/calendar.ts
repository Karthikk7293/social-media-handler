/**
 * Month-grid helpers for the content calendar. Dates here are in the
 * viewer's local timezone (the grid renders in the browser), so tests build
 * dates with the local Date constructor. Pure.
 */
import type { Post } from "../types.ts";

export interface MonthRef {
  year: number;
  /** 0-11. */
  month: number;
}

export interface CalendarDay {
  /** Local YYYY-MM-DD. */
  key: string;
  date: Date;
  dayOfMonth: number;
  /** Belongs to the month on show (the grid pads with days from the months around it). */
  inMonth: boolean;
  isToday: boolean;
  /** Before today (local). */
  isPast: boolean;
}

export const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Local YYYY-MM-DD of a date. */
export function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "2026-03" for March 2026. */
export function monthKey(ref: MonthRef): string {
  return `${ref.year}-${pad(ref.month + 1)}`;
}

export function monthOf(date: Date): MonthRef {
  return { year: date.getFullYear(), month: date.getMonth() };
}

/** Reads a ?month=YYYY-MM value; null when it's missing or not a sensible month. */
export function parseMonthParam(value: string | null | undefined): MonthRef | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  if (year < 2000 || year > 2100 || month < 0 || month > 11) return null;
  return { year, month };
}

export function shiftMonth(ref: MonthRef, delta: number): MonthRef {
  const d = new Date(ref.year, ref.month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/** Monday = 0 ... Sunday = 6. */
export function mondayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/** The first and the day after the last day on the grid (whole weeks, Monday first). */
export function gridRange(ref: MonthRef): { start: Date; end: Date } {
  const first = new Date(ref.year, ref.month, 1);
  const start = new Date(ref.year, ref.month, 1 - mondayIndex(first));
  const last = new Date(ref.year, ref.month + 1, 0);
  const end = new Date(ref.year, ref.month + 1, 0 + (7 - mondayIndex(last)));
  return { start, end };
}

/** Weeks of days for the month, Monday first, padded with the neighbouring months' days. */
export function monthGrid(ref: MonthRef, now: Date = new Date()): CalendarDay[][] {
  const { start, end } = gridRange(ref);
  const todayKey = localDayKey(now);
  const weeks: CalendarDay[][] = [];
  let week: CalendarDay[] = [];
  for (let d = new Date(start); d < end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const key = localDayKey(d);
    week.push({
      key,
      date: d,
      dayOfMonth: d.getDate(),
      inMonth: d.getMonth() === ref.month && d.getFullYear() === ref.year,
      isToday: key === todayKey,
      isPast: key < todayKey,
    });
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  return weeks;
}

/**
 * The time a post sits at on the calendar: when it went out for published,
 * partial and failed posts (falling back to the planned time), else the
 * planned time. Drafts without a time aren't on the calendar.
 */
export function postCalendarTime(post: Pick<Post, "status" | "scheduledAt" | "publishedAt" | "updatedAt">): string | null {
  switch (post.status) {
    case "published":
    case "partial":
      return post.publishedAt ?? post.scheduledAt;
    case "failed":
      return post.scheduledAt ?? post.publishedAt ?? post.updatedAt;
    default:
      return post.scheduledAt;
  }
}

/** Posts keyed by the local day they sit on, each day sorted by time. */
export function groupPostsByDay<T extends Pick<Post, "status" | "scheduledAt" | "publishedAt" | "updatedAt">>(
  posts: readonly T[],
): Map<string, T[]> {
  const byDay = new Map<string, { at: number; post: T }[]>();
  for (const post of posts) {
    const iso = postCalendarTime(post);
    if (!iso) continue;
    const at = Date.parse(iso);
    if (Number.isNaN(at)) continue;
    const key = localDayKey(new Date(at));
    const list = byDay.get(key) ?? [];
    list.push({ at, post });
    byDay.set(key, list);
  }
  const result = new Map<string, T[]>();
  for (const [key, list] of byDay) {
    result.set(
      key,
      list.sort((a, b) => a.at - b.at).map((entry) => entry.post),
    );
  }
  return result;
}

/** Keeps the local time of day of `iso` and moves it to the local day `dayKey`. */
export function moveToDay(iso: string, dayKey: string): string {
  const original = new Date(iso);
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(y, m - 1, d, original.getHours(), original.getMinutes(), 0, 0).toISOString();
}

/** "YYYY-MM-DDTHH:mm" for a datetime-local input, in local time. */
export function toLocalInputValue(date: Date): string {
  return `${localDayKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A datetime-local value (local time) as an ISO UTC string, or null when it isn't a valid time. */
export function localInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** A ?date=YYYY-MM-DD value, or null. */
export function parseDayParam(value: string | null | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? value : null;
}
