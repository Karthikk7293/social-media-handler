"use client";

import Link from "next/link";
import { Check, ChevronDown, Users } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { PlatformIcon } from "@/components/ui/platform-icon";
import type { AccountId, Platform } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface AccountOption {
  id: AccountId;
  platform: Platform;
  name: string;
  handle: string | null;
  href: string;
}

function handleText(handle: string | null): string | null {
  if (!handle) return null;
  return handle.startsWith("@") ? handle : `@${handle}`;
}

/**
 * Picks one account or all of them. A disclosure menu of links, so every
 * choice is a shareable URL (?account=...). Closes on Escape, on a click
 * outside, and after a choice.
 */
export function AccountFilter({
  options,
  selectedId,
  allHref,
  allLabel = "All accounts",
}: {
  options: AccountOption[];
  selectedId: AccountId | null;
  allHref: string;
  allLabel?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const selected = options.find((o) => o.id === selectedId) ?? null;

  useEffect(() => {
    const details = ref.current;
    if (!details) return;
    const close = () => {
      details.open = false;
    };
    const onPointer = (e: PointerEvent) => {
      if (details.open && !details.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && details.open) {
        close();
        details.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const close = () => {
    if (ref.current) ref.current.open = false;
  };

  const item = (href: string, active: boolean, content: ReactNode, key: string) => (
    <li key={key}>
      <Link
        href={href}
        scroll={false}
        onClick={close}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm",
          active ? "bg-accent-soft text-accent-text" : "text-ink hover:bg-surface-2",
        )}
      >
        {content}
        <Check aria-hidden strokeWidth={2.5} className={cn("ml-auto size-4 shrink-0", active ? "opacity-100" : "opacity-0")} />
      </Link>
    </li>
  );

  return (
    <nav aria-label="Account" className="relative">
      <details ref={ref} className="group">
        <summary className="inline-flex h-9 max-w-[18rem] cursor-pointer list-none items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-ink select-none hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
          <span className="sr-only">Account: </span>
          {selected ? (
            <PlatformIcon platform={selected.platform} size={16} />
          ) : (
            <Users aria-hidden className="size-4 shrink-0 text-ink-2" />
          )}
          <span className="truncate">{selected ? selected.name : allLabel}</span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-2 transition-transform group-open:rotate-180" />
        </summary>
        <div className="absolute left-0 z-30 mt-1 w-[min(20rem,calc(100vw-2rem))] rounded-lg border border-line bg-surface p-1 shadow-lg">
          <ul className="flex max-h-80 flex-col gap-0.5 overflow-y-auto">
            {item(
              allHref,
              selected === null,
              <>
                <Users aria-hidden className="size-4 shrink-0 text-ink-2" />
                <span>{allLabel}</span>
              </>,
              "all",
            )}
            {options.map((o) =>
              item(
                o.href,
                o.id === selected?.id,
                <>
                  <PlatformIcon platform={o.platform} size={18} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{o.name}</span>
                    {handleText(o.handle) ? <span className="truncate text-xs text-ink-2">{handleText(o.handle)}</span> : null}
                  </span>
                </>,
                o.id,
              ),
            )}
          </ul>
        </div>
      </details>
    </nav>
  );
}
