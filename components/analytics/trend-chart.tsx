"use client";

import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import type { ChartPoint } from "@/lib/analytics/aggregate";
import { formatDayShort } from "@/lib/format";
import { ChartTooltip } from "./chart-tooltip";
import { axisTickFormatter, type MetricFormat } from "./format";

const TICK = { fill: "var(--ink-2)", fontSize: 12 };

/**
 * One series over time, in the single chart hue. "area" fills down to a zero
 * baseline (for flows: views, engagements); "line" is unfilled on a fitted
 * axis (for levels: followers), where a zero baseline would flatten it.
 * Hover or arrow keys move a crosshair with one tooltip. Pair it with a data
 * table (MetricChart does) so no value is hover-only.
 */
export function TrendChart({
  data,
  seriesLabel,
  format = "count",
  variant = "area",
  height = 240,
  title,
}: {
  data: ChartPoint[];
  seriesLabel: string;
  format?: MetricFormat;
  variant?: "area" | "line";
  /** Total height in px, including the x-axis labels. */
  height?: number;
  /** Accessible name of the chart. */
  title: string;
}) {
  const max = data.reduce((m, d) => Math.max(m, d.value ?? 0), 0);

  return (
    <AreaChart
      responsive
      data={data}
      style={{ width: "100%", height }}
      margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
      title={title}
      accessibilityLayer
    >
      <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeWidth={1} />
      <XAxis
        dataKey="date"
        tickFormatter={(d: string) => formatDayShort(d)}
        tick={TICK}
        tickLine={false}
        axisLine={{ stroke: "var(--chart-axis)" }}
        tickMargin={8}
        minTickGap={28}
      />
      <YAxis
        width="auto"
        tickFormatter={axisTickFormatter(max, format)}
        tick={TICK}
        tickLine={false}
        axisLine={false}
        tickCount={4}
        allowDecimals={format === "percent"}
        domain={variant === "line" ? ["auto", "auto"] : [0, "auto"]}
      />
      <Tooltip
        cursor={{ stroke: "var(--chart-axis)", strokeWidth: 1 }}
        isAnimationActive={false}
        content={(props) => (
          <ChartTooltip
            active={props.active}
            date={props.label}
            value={props.payload?.[0]?.value}
            seriesLabel={seriesLabel}
            format={format}
          />
        )}
      />
      <Area
        type="linear"
        dataKey="value"
        name={seriesLabel}
        stroke="var(--chart-1)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={variant === "area" ? "var(--chart-1-wash)" : "transparent"}
        fillOpacity={1}
        connectNulls
        dot={false}
        activeDot={{ r: 4, fill: "var(--chart-1)", stroke: "var(--surface)", strokeWidth: 2 }}
        isAnimationActive={false}
      />
    </AreaChart>
  );
}
