import { formatDayLong } from "@/lib/format";
import { formatMetric, type MetricFormat } from "./format";

/**
 * The hover readout for a single-series chart: the value leads (strong,
 * high contrast), the series name and date follow in secondary text, keyed
 * by a short stroke of the series color.
 */
export function ChartTooltip({
  active,
  date,
  value,
  seriesLabel,
  format,
}: {
  active: boolean | undefined;
  date: string | number | undefined;
  value: unknown;
  seriesLabel: string;
  format: MetricFormat;
}) {
  if (!active || date === undefined) return null;
  const number = typeof value === "number" ? value : null;
  return (
    <div className="pointer-events-none rounded-lg border border-line bg-surface px-3 py-2 shadow-lg">
      <div className="flex items-center gap-2">
        <span aria-hidden className="h-0.5 w-3 shrink-0 rounded-full bg-chart-1" />
        <span className="tabular text-sm font-semibold text-ink">{formatMetric(number, format, "full")}</span>
      </div>
      <p className="mt-0.5 text-xs text-ink-2">
        {seriesLabel} · {formatDayLong(String(date))}
      </p>
    </div>
  );
}
