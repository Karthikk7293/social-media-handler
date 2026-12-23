/** Date ranges for analytics and reports. Pure; all days are UTC YYYY-MM-DD keys. */
import type { DateKey } from "./types.ts";

export const RANGE_OPTIONS = [7, 30, 90] as const;
export type RangeDays = (typeof RANGE_OPTIONS)[number];
export const DEFAULT_RANGE: RangeDays = 30;

export function parseRange(value: string | string[] | undefined | null): RangeDays {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number(raw);
  return (RANGE_OPTIONS as readonly number[]).includes(n) ? (n as RangeDays) : DEFAULT_RANGE;
}

export function dateKey(date: Date): DateKey {
  return date.toISOString().slice(0, 10);
}

export function addDays(key: DateKey, days: number): DateKey {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return dateKey(d);
}

/** Every day from `since` to `until`, inclusive. */
export function daysBetween(since: DateKey, until: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let k = since; k <= until; k = addDays(k, 1)) out.push(k);
  return out;
}

export interface Period {
  since: DateKey;
  until: DateKey;
}

/**
 * The current period ends yesterday (today is incomplete on every platform),
 * and the previous period is the same length right before it.
 */
export function periodsFor(days: RangeDays, today: Date = new Date()): { current: Period; previous: Period } {
  const until = addDays(dateKey(today), -1);
  const since = addDays(until, -(days - 1));
  const prevUntil = addDays(since, -1);
  const prevSince = addDays(prevUntil, -(days - 1));
  return { current: { since, until }, previous: { since: prevSince, until: prevUntil } };
}
