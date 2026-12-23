import type { ChartPoint } from "@/lib/analytics/aggregate";
import { formatDayLong } from "@/lib/format";
import { DataTableToggle } from "./data-table";
import { formatMetric, type MetricFormat } from "./format";
import { TrendChart } from "./trend-chart";

/** A trend chart plus its "Show data table" twin. Server component; the chart itself hydrates on the client. */
export function MetricChart({
  points,
  seriesLabel,
  title,
  format = "count",
  variant = "area",
  height,
}: {
  points: ChartPoint[];
  seriesLabel: string;
  /** Accessible name of the chart and caption of its table. */
  title: string;
  format?: MetricFormat;
  variant?: "area" | "line";
  height?: number;
}) {
  return (
    <figure>
      <TrendChart data={points} seriesLabel={seriesLabel} title={title} format={format} variant={variant} height={height} />
      <figcaption className="sr-only">{title}. The data table below lists every value.</figcaption>
      <DataTableToggle
        caption={title}
        head={["Date", seriesLabel]}
        rows={points.map((p) => [formatDayLong(p.date), formatMetric(p.value, format, "full")])}
      />
    </figure>
  );
}
