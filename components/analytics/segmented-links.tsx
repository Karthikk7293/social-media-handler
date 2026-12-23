"use client";

import Link, { useLinkStatus } from "next/link";
import { Check } from "lucide-react";
import { PlatformIcon } from "@/components/ui/platform-icon";
import type { Platform } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface SegmentOption {
  href: string;
  label: string;
  active: boolean;
  /** Shows the platform's icon before the label. */
  platform?: Platform;
}

/** Dims the label while its navigation is pending; the page keeps showing until the new one is ready. */
function SegmentLabel({ option }: { option: SegmentOption }) {
  const { pending } = useLinkStatus();
  return (
    <span className={cn("inline-flex items-center gap-1.5 transition-opacity", pending && "animate-pulse opacity-60")}>
      {option.active ? <Check aria-hidden className="size-4 shrink-0" strokeWidth={2.5} /> : null}
      {option.platform ? <PlatformIcon platform={option.platform} size={16} /> : null}
      {option.label}
    </span>
  );
}

/**
 * A row of links that behaves like a segmented control: each option is a URL
 * (so it can be shared, bookmarked and used without JavaScript), and the
 * selected one is marked with a check and aria-current.
 */
export function SegmentedLinks({
  label,
  options,
  size = "md",
  className,
}: {
  /** Accessible name of the group, e.g. "Date range". */
  label: string;
  options: SegmentOption[];
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn("max-w-full overflow-x-auto", className)}>
      <ul className="inline-flex gap-0.5 rounded-lg border border-line bg-surface p-0.5">
        {options.map((option) => (
          <li key={option.href} className="shrink-0">
            <Link
              href={option.href}
              scroll={false}
              aria-current={option.active ? "page" : undefined}
              className={cn(
                "inline-flex items-center rounded-md font-medium whitespace-nowrap transition-colors",
                size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-sm",
                option.active ? "bg-accent-soft text-accent-text" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
              )}
            >
              <SegmentLabel option={option} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
