import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The marker that a section shows demo data, not live data. Put it next to
 * the heading of any section whose numbers or actions aren't real yet. The
 * reason says what to add to make it live; hover or focus shows it, and it
 * is always in the accessible name.
 */
export function DemoBadge({
  reason,
  href = "/setup",
  className,
}: {
  reason: string;
  /**
   * Where to go to fix it (defaults to the Setup page, which only admins can
   * open once the app is live). Null when the viewer can't fix it: the badge
   * still explains, it just isn't a link.
   */
  href?: string | null;
  className?: string;
}) {
  const pill = "inline-flex items-center gap-1 rounded-full border border-warn/60 bg-warn-soft px-2 py-0.5 text-xs font-semibold text-ink no-print";
  const label = (
    <>
      <span aria-hidden className="size-1.5 rounded-full bg-warn" />
      Demo
    </>
  );
  return (
    <span className={cn("group relative inline-flex", className)}>
      {href ? (
        <Link href={href} aria-label={`Demo data. ${reason}`} className={pill}>
          {label}
        </Link>
      ) : (
        // Focusable so keyboard users can open the explanation too.
        <span tabIndex={0} role="note" aria-label={`Demo data. ${reason}`} className={pill}>
          {label}
        </span>
      )}
      <span
        role="tooltip"
        className="pointer-events-none absolute top-full left-0 z-30 mt-1.5 hidden w-64 rounded-lg border border-line bg-surface p-2.5 text-xs leading-relaxed font-normal text-ink-2 shadow-lg group-focus-within:block group-hover:block"
      >
        {reason}
      </span>
      <span className="hidden text-xs font-semibold print:inline">(Demo data)</span>
    </span>
  );
}
