import { formatCompact, formatDelta, formatNumber, formatPercent } from "@/lib/format";

/** How a metric's values read: counts (12.9K) or ratios (4.2%). */
export type MetricFormat = "count" | "percent";

/** A value for display. Counts are compact (12.9K) or full (12,904); ratios are percentages. */
export function formatMetric(value: number | null | undefined, format: MetricFormat, style: "compact" | "full" = "compact"): string {
  if (format === "percent") return formatPercent(value, style === "full" ? 2 : 1);
  return style === "full" ? formatNumber(value) : formatCompact(value);
}

/** "+0.4 pts" / "−0.2 pts" for a change in a rate (0.004 = 0.4 points). */
export function formatPoints(diff: number | null): string {
  if (diff === null || !Number.isFinite(diff)) return "—";
  const pts = (diff * 100).toFixed(1);
  if (Math.abs(diff) < 0.0005) return "0.0 pts";
  return diff > 0 ? `+${pts} pts` : `−${pts.replace("-", "")} pts`;
}

export function formatChange(change: number | null, kind: "percent" | "points"): string {
  return kind === "points" ? formatPoints(change) : formatDelta(change);
}

/** "+1,204" / "−37": a signed whole number with a real minus sign. */
export function formatSigned(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  return value > 0 ? `+${formatNumber(value)}` : `−${formatNumber(Math.abs(value))}`;
}

/**
 * Y-axis ticks use one style per axis: in full while the axis stays under
 * 10,000 (0 / 2,000 / 4,000), compact once it reaches it (0 / 10K / 20K).
 */
export function axisTickFormatter(max: number, format: MetricFormat): (value: number) => string {
  if (format === "percent") return (v) => formatPercent(v, 1);
  if (Math.abs(max) >= 10_000) {
    const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
    return (v) => compact.format(v);
  }
  return (v) => formatNumber(v);
}

/** A path with query params, leaving out empty values. */
export function hrefWith(path: string, params: Record<string, string | number | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") query.set(key, String(value));
  }
  const qs = query.toString();
  return qs ? `${path}?${qs}` : path;
}
