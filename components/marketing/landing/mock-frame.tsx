import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * An app window around a static screen mock. The mock is a picture of the
 * product, so the frame is one image to assistive tech, named by `label`,
 * and always says "Demo workspace": every name and number in it is sample data.
 */
export function MockFrame({
  label,
  title,
  children,
  className,
}: {
  /** Accessible name of the picture. */
  label: string;
  /** Shown in the title bar. */
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        "overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-[0_30px_80px_-40px_rgba(0,0,0,0.45)] select-none",
        className,
      )}
    >
      <div className="flex items-center gap-3 border-b border-line bg-surface-2 px-4 py-2.5">
        <span className="flex shrink-0 gap-1.5">
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
        </span>
        <span className="min-w-0 truncate text-xs font-medium text-ink-2">{title}</span>
        <DemoPill className="ml-auto" />
      </div>
      {children}
    </div>
  );
}

/** The "Demo workspace" marker, matching the app's Demo badge. */
export function DemoPill({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border border-warn/60 bg-warn-soft px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-ink",
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-warn" />
      Demo workspace
    </span>
  );
}

/** A rise, drawn with an arrow so direction never relies on colour alone. */
export function MockDelta({ value, className }: { value: string; className?: string }) {
  return (
    <span className={cn("tabular inline-flex items-center gap-0.5 font-medium text-good", className)}>
      <ArrowUpRight className="size-3 shrink-0" aria-hidden />
      {value}
    </span>
  );
}

/** Points of a line through `values`, scaled into a width × height box with some headroom. */
export function chartPoints(values: number[], width: number, height: number, pad = 8): [number, number][] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = width / (values.length - 1);
  return values.map((v, i) => [
    Math.round(i * step * 10) / 10,
    Math.round((pad + (1 - (v - min) / span) * (height - pad * 2)) * 10) / 10,
  ]);
}

export function linePath(points: [number, number][]): string {
  return points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x} ${y}`).join(" ");
}

export function areaPath(points: [number, number][], height: number): string {
  const last = points[points.length - 1];
  return `${linePath(points)} L${last[0]} ${height} L0 ${height} Z`;
}
