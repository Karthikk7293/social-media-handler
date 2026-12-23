import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Delta } from "./delta";
import { Sparkline } from "./sparkline";

export interface StatTileProps {
  /** Sentence case, no colon. */
  label: string;
  /** Already formatted, compact (12.9K). */
  value: string;
  change: number | null;
  changeKind?: "percent" | "points";
  upIsGood?: boolean;
  /** What the change compares with, e.g. "vs previous 30 days". */
  comparison: string;
  /** A short extra line, e.g. "+1,204 new followers". */
  note?: ReactNode;
  spark?: { previous: (number | null)[]; current: (number | null)[] };
  className?: string;
}

/** One headline number. Render inside a <dl> (see StatTiles). */
export function StatTile({ label, value, change, changeKind = "percent", upIsGood = true, comparison, note, spark, className }: StatTileProps) {
  return (
    <div className={cn("print-plain flex min-w-0 flex-col rounded-xl border border-line bg-surface p-4", className)}>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="mt-1 flex flex-1 flex-col">
        <span className="text-2xl font-semibold tracking-tight text-ink">{value}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs">
          <Delta change={change} kind={changeKind} upIsGood={upIsGood} />
          <span className="text-ink-2">{comparison}</span>
        </span>
        {note ? <span className="mt-0.5 text-xs text-ink-2">{note}</span> : null}
        {spark ? (
          <span className="mt-auto block pt-3">
            <Sparkline previous={spark.previous} current={spark.current} />
          </span>
        ) : null}
      </dd>
    </div>
  );
}

export function StatTiles({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <dl aria-label={label} className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>
      {children}
    </dl>
  );
}
