"use client";

import { useHydrated } from "./use-hydrated";

export type LocalTimeStyle = "datetime" | "date" | "time" | "weekday-datetime";

const FORMATS: Record<LocalTimeStyle, Intl.DateTimeFormatOptions> = {
  datetime: { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" },
  date: { month: "short", day: "numeric", year: "numeric" },
  time: { hour: "numeric", minute: "2-digit" },
  "weekday-datetime": { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
};

export function formatLocal(iso: string, style: LocalTimeStyle = "datetime"): string {
  return new Date(iso).toLocaleString("en", FORMATS[style]);
}

/**
 * A time in the viewer's timezone. The server render (and hydration) shows
 * the UTC time marked "UTC"; the browser then swaps in local time.
 */
export function LocalTime({ iso, style = "datetime", className }: { iso: string; style?: LocalTimeStyle; className?: string }) {
  const hydrated = useHydrated();
  const text = hydrated
    ? formatLocal(iso, style)
    : `${new Date(iso).toLocaleString("en", { ...FORMATS[style], timeZone: "UTC" })}${style === "date" ? "" : " UTC"}`;
  return (
    <time dateTime={iso} className={className} suppressHydrationWarning>
      {text}
    </time>
  );
}
