import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A plain table of a chart's numbers: the chart's twin for keyboard and
 * screen-reader users, and for anyone who wants exact values. The first
 * column is the row header; the rest are right-aligned numbers.
 */
export function DataTable({
  caption,
  head,
  rows,
  className,
}: {
  caption: string;
  head: readonly string[];
  rows: readonly (readonly ReactNode[])[];
  className?: string;
}) {
  return (
    <div className={cn("overflow-auto rounded-lg border border-line", className)}>
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-surface-2">
          <tr>
            {head.map((label, i) => (
              <th key={label} scope="col" className={cn("px-3 py-2 font-medium whitespace-nowrap text-ink-2", i === 0 ? "text-left" : "text-right")}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-t border-line">
              {row.map((cell, i) =>
                i === 0 ? (
                  <th key={i} scope="row" className="px-3 py-1.5 text-left font-normal whitespace-nowrap text-ink">
                    {cell}
                  </th>
                ) : (
                  <td key={i} className="tabular px-3 py-1.5 text-right whitespace-nowrap text-ink">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "Show data table" under a chart: a native <details>, so it works without JavaScript and by keyboard. */
export function DataTableToggle(props: { caption: string; head: readonly string[]; rows: readonly (readonly ReactNode[])[] }) {
  return (
    <details className="group no-print mt-3">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md text-sm font-medium text-ink-2 select-none hover:text-ink [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-4 transition-transform group-open:rotate-90" />
        <span className="group-open:hidden">Show data table</span>
        <span className="hidden group-open:inline">Hide data table</span>
      </summary>
      <DataTable {...props} className="mt-3 max-h-80" />
    </details>
  );
}
