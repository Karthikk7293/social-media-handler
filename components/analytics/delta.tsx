import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatChange } from "./format";

/**
 * A signed change with an arrow, so direction never relies on color alone.
 * Color says whether the change is good: direction × whether up is good.
 */
export function Delta({
  change,
  kind = "percent",
  upIsGood = true,
  className,
}: {
  change: number | null;
  /** "percent" for relative changes, "points" for a change in a rate. */
  kind?: "percent" | "points";
  upIsGood?: boolean;
  className?: string;
}) {
  if (change === null || !Number.isFinite(change)) {
    return (
      <span className={cn("inline-flex items-center gap-0.5 font-medium text-ink-2", className)}>
        <Minus aria-hidden className="size-3.5" />
        <span aria-hidden>—</span>
        <span className="sr-only">No earlier data to compare with</span>
      </span>
    );
  }

  const text = formatChange(change, kind);
  // Anything that rounds to 0.0 (percent or points) reads as no change.
  const flat = Math.abs(change) < 0.0005;
  const up = change > 0;
  const tone = flat ? "text-ink-2" : up === upIsGood ? "text-good" : "text-bad";
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;

  return (
    <span className={cn("tabular inline-flex items-center gap-0.5 font-medium", tone, className)}>
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only">{flat ? "No change, " : up ? "Up " : "Down "}</span>
      {text}
    </span>
  );
}
