import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Loading placeholders. Each `loading.tsx` builds its page's rough shape from
 * these, so the layout doesn't jump when the real content arrives. The sheen
 * (in app/(app)/app.css) is off under reduced motion; the blocks stay.
 */

/** One placeholder block. Decorative, so hidden from assistive tech. */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div aria-hidden className={cn("skeleton rounded-md bg-surface-3", className)} {...props} />;
}

/**
 * Wraps a whole loading layout: screen readers hear one polite "Loading …"
 * status, and the placeholders underneath are hidden from them.
 */
export function LoadingPage({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div aria-busy="true" className={className}>
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden>{children}</div>
    </div>
  );
}

/** The shape of <PageHeader>: title, a line or two of description, optional actions. */
export function SkeletonPageHeader({
  titleWidth = "w-44",
  description = 1,
  actions = [],
}: {
  titleWidth?: string;
  /** Number of description lines. */
  description?: 0 | 1 | 2;
  /** Width classes of the action buttons on the right. */
  actions?: string[];
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 flex-1">
        <Skeleton className={cn("h-8 rounded-lg", titleWidth)} />
        {description > 0 ? (
          <div className="mt-2 flex max-w-2xl flex-col gap-1.5">
            <Skeleton className={cn("h-4", description === 2 ? "w-full" : "w-full max-w-lg")} />
            {description === 2 ? <Skeleton className="h-4 w-3/5" /> : null}
          </div>
        ) : null}
      </div>
      {actions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {actions.map((width, i) => (
            <Skeleton key={i} className={cn("h-10 rounded-lg", width)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** A Card with a CardHeader-like title row; the body is whatever you pass. */
export function SkeletonCard({
  title = "w-36",
  description = "w-56",
  actions,
  className,
  bodyClassName,
  children,
}: {
  /** Width class of the title bar, or null for a card without a header. */
  title?: string | null;
  /** Width class of the description bar, or null for none. */
  description?: string | null;
  actions?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("rounded-xl border border-line bg-surface", className)}>
      {title ? (
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            <Skeleton className={cn("h-5", title)} />
            {description ? <Skeleton className={cn("mt-1.5 h-4 bg-surface-2", description)} /> : null}
          </div>
          {actions}
        </div>
      ) : null}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </div>
  );
}

/** A row of segmented links (date range, platform, chart metric). Widths in px. */
export function SkeletonSegmented({ items, size = "md", className }: { items: number[]; size?: "sm" | "md"; className?: string }) {
  return (
    <div className={cn("inline-flex max-w-full gap-0.5 overflow-hidden rounded-lg border border-line bg-surface p-0.5", className)}>
      {items.map((width, i) => (
        <Skeleton
          key={i}
          className={cn("shrink-0 rounded-md", size === "sm" ? "h-7" : "h-8", i === 0 ? "bg-surface-3" : "bg-surface-2")}
          style={{ width }}
        />
      ))}
    </div>
  );
}

/** The analytics filter row: date range, optional extra filters, account picker, period. */
export function SkeletonFilterRow({ children, account = true }: { children?: ReactNode; account?: boolean }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3">
      <SkeletonSegmented items={[72, 76, 76]} />
      {children}
      {account ? <Skeleton className="h-9 w-40 rounded-lg bg-surface-2" /> : null}
      <Skeleton className="h-4 w-44 bg-surface-2" />
    </div>
  );
}

/** The four headline tiles (followers, views, engagements, rate). */
export function SkeletonStatTiles({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col rounded-xl border border-line bg-surface p-4">
          <Skeleton className="h-4 w-20 bg-surface-2" />
          <Skeleton className="mt-2 h-7 w-24" />
          <Skeleton className="mt-2 h-3 w-28 bg-surface-2" />
          <Skeleton className="mt-4 h-8 w-full bg-surface-2" />
        </div>
      ))}
    </div>
  );
}

/** A trend chart plus its "Show data table" line. */
export function SkeletonChart({ height = 240 }: { height?: number }) {
  return (
    <div>
      <Skeleton className="w-full rounded-lg bg-surface-2" style={{ height }} />
      <Skeleton className="mt-3 h-5 w-32 bg-surface-2" />
    </div>
  );
}

/** List rows: a thumbnail or avatar, then two or three lines of text. */
export function SkeletonList({
  rows = 4,
  media = "square",
  lines = 2,
  className,
}: {
  rows?: number;
  media?: "square" | "circle" | "none";
  lines?: 2 | 3;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col divide-y divide-line", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-3 py-3 first:pt-0 last:pb-0">
          {media === "square" ? <Skeleton className="size-12 shrink-0 rounded-lg" /> : null}
          {media === "circle" ? <Skeleton className="size-10 shrink-0 rounded-full" /> : null}
          <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
            <Skeleton className="h-3.5 w-4/5" />
            <Skeleton className="h-3 w-2/5 bg-surface-2" />
            {lines === 3 ? <Skeleton className="h-3 w-3/5 bg-surface-2" /> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Horizontal bars with a label, like the platform breakdown and interactions lists. */
export function SkeletonBars({ rows = 4, icon = true }: { rows?: number; icon?: boolean }) {
  const widths = ["w-11/12", "w-3/4", "w-1/2", "w-1/3", "w-1/4"];
  return (
    <div className="flex flex-col gap-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              {icon ? <Skeleton className="size-[18px] rounded-md" /> : null}
              <Skeleton className="h-4 w-24" />
            </span>
            <Skeleton className="h-4 w-14 bg-surface-2" />
          </div>
          <Skeleton className={cn("h-2 rounded-full bg-surface-2", widths[i % widths.length])} />
        </div>
      ))}
    </div>
  );
}

/** A data table: a header row and body rows. */
export function SkeletonTable({ rows = 6, cols = 6, className }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-lg border border-line", className)}>
      <div className="flex gap-6 bg-surface-2 px-3 py-2.5">
        {Array.from({ length: cols }, (_, c) => (
          <Skeleton key={c} className={cn("h-3.5 bg-surface-3", c === 0 ? "w-28" : "ml-auto w-14")} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-6 border-t border-line px-3 py-2.5">
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton key={c} className={cn("h-3.5", c === 0 ? "w-32" : "ml-auto w-12 bg-surface-2")} />
          ))}
        </div>
      ))}
    </div>
  );
}
