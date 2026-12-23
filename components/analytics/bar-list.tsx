import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Delta } from "./delta";

export interface BarRow {
  key: string;
  /** Row label, e.g. a PlatformLabel. */
  label: ReactNode;
  /** Badges or notes shown after the label. */
  extra?: ReactNode;
  /** A secondary line under the label. */
  note?: ReactNode;
  value: number;
  /** The value as printed at the bar's end. */
  display: string;
  change?: number | null;
  changeKind?: "percent" | "points";
  /** 1 nests the row under the one above it (an account under its platform). */
  level?: 0 | 1;
}

/**
 * Horizontal bars for comparing a few rows: one hue, 8px thick, square at the
 * baseline and rounded at the data end. Every value is printed in the row, so
 * the bars need no tooltip and the list reads fine without them.
 */
export function BarList({ rows, label, className }: { rows: BarRow[]; label: string; className?: string }) {
  const max = rows.reduce((m, r) => Math.max(m, r.value), 0);
  const showChange = rows.some((r) => r.change !== undefined);

  return (
    <ul aria-label={label} className={className}>
      {rows.map((row) => {
        const share = max > 0 ? (row.value / max) * 100 : 0;
        const nested = row.level === 1;
        return (
          <li
            key={row.key}
            className={cn(
              "grid items-center gap-x-4 gap-y-2",
              // Accounts sit under their platform without a divider; platforms are divided.
              nested ? "pt-0 pb-3 pl-7" : "border-t border-line py-3 first:border-t-0",
              showChange
                ? "grid-cols-[minmax(0,1fr)_auto_auto] sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_4.5rem_5.5rem]"
                : "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_4.5rem]",
            )}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {row.label}
                {row.extra}
              </div>
              {row.note ? <p className="mt-0.5 truncate text-xs text-ink-2">{row.note}</p> : null}
            </div>
            <div aria-hidden className={cn("row-start-2 sm:row-start-auto", showChange ? "col-span-3 sm:col-span-1" : "col-span-2 sm:col-span-1")}>
              <div
                className={cn("rounded-r-[4px] bg-chart-1", nested ? "h-1.5" : "h-2")}
                style={{ width: `${share}%`, minWidth: row.value > 0 ? 2 : 0 }}
              />
            </div>
            <div className={cn("tabular text-right text-sm text-ink", nested ? "font-medium" : "font-semibold")}>{row.display}</div>
            {showChange ? (
              <div className="text-right text-xs">
                {row.change !== undefined ? <Delta change={row.change} kind={row.changeKind} /> : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
