import type { ReactNode } from "react";
import { RANGE_OPTIONS, type Period, type RangeDays } from "@/lib/range";
import { formatDayLong, formatDayShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import { hrefWith } from "./format";
import { SegmentedLinks } from "./segmented-links";

/** "Nov 23 – Dec 22, 2026". */
export function formatPeriod(period: Period): string {
  return `${formatDayShort(period.since)} – ${formatDayLong(period.until)}`;
}

/** Last 7 / 30 / 90 days, as links that keep the page's other params. */
export function RangePicker({
  path,
  range,
  params = {},
}: {
  path: string;
  range: RangeDays;
  /** Other query params to keep, e.g. { metric: "views" }. */
  params?: Record<string, string | undefined>;
}) {
  return (
    <SegmentedLinks
      label="Date range"
      options={RANGE_OPTIONS.map((days) => ({
        href: hrefWith(path, { ...params, range: days }),
        label: `${days} days`,
        active: days === range,
      }))}
    />
  );
}

/** The row of filters above the content they scope, with the period they select. */
export function FilterRow({ children, period, className }: { children: ReactNode; period: Period; className?: string }) {
  return (
    <div className={cn("no-print mb-6 flex flex-wrap items-center gap-x-4 gap-y-3", className)}>
      {children}
      <p className="text-sm text-ink-2">
        <span className="sr-only">Showing </span>
        {formatPeriod(period)}
      </p>
    </div>
  );
}
