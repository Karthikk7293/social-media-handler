"use client";

import { CornerUpLeft } from "lucide-react";
import type { KeyboardEvent } from "react";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AuthorAvatar } from "./author-avatar";
import { KIND_ICON, displayHandle, kindLabel, type ViewItem } from "./model";

export function rowDomId(id: string): string {
  return `inbox-row-${id.replace(/[^A-Za-z0-9_-]/g, "_")}`;
}

/**
 * The conversation list: one button per item, with a roving tab stop so Tab
 * enters and leaves the list in one step. Arrow keys (and j/k, handled by the
 * view) move between rows; Enter or Space opens one.
 */
export function InboxList({
  items,
  selectedId,
  tabStopId,
  now,
  onOpen,
  onFocusRow,
  registerRow,
}: {
  items: ViewItem[];
  selectedId: string | null;
  /** The row that takes the list's single tab stop. */
  tabStopId: string | null;
  now: Date;
  onOpen: (id: string) => void;
  onFocusRow: (id: string) => void;
  registerRow: (id: string, el: HTMLButtonElement | null) => void;
}) {
  function onKeyDown(e: KeyboardEvent<HTMLUListElement>) {
    const index = items.findIndex((i) => rowDomId(i.id) === (e.target as HTMLElement).id);
    if (index === -1) return;
    let next = -1;
    if (e.key === "ArrowDown") next = Math.min(index + 1, items.length - 1);
    else if (e.key === "ArrowUp") next = Math.max(index - 1, 0);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next === -1) return;
    e.preventDefault();
    document.getElementById(rowDomId(items[next].id))?.focus();
  }

  return (
    <ul aria-label="Conversations" className="divide-y divide-line" onKeyDown={onKeyDown}>
      {items.map((item) => (
        <li key={item.id} className="cv-auto [--cv-size:84px]">
          <Row
            item={item}
            selected={item.id === selectedId}
            tabbable={item.id === tabStopId}
            now={now}
            onOpen={onOpen}
            onFocusRow={onFocusRow}
            registerRow={registerRow}
          />
        </li>
      ))}
    </ul>
  );
}

function Row({
  item,
  selected,
  tabbable,
  now,
  onOpen,
  onFocusRow,
  registerRow,
}: {
  item: ViewItem;
  selected: boolean;
  tabbable: boolean;
  now: Date;
  onOpen: (id: string) => void;
  onFocusRow: (id: string) => void;
  registerRow: (id: string, el: HTMLButtonElement | null) => void;
}) {
  const KindIcon = KIND_ICON[item.kind];
  const handle = displayHandle(item.platform, item.authorHandle);
  const last = item.replies.at(-1);
  const answered = last?.fromUs === true;
  const unread = !item.read;

  return (
    <button
      type="button"
      id={rowDomId(item.id)}
      ref={(el) => registerRow(item.id, el)}
      tabIndex={tabbable ? 0 : -1}
      aria-current={selected ? "true" : undefined}
      onClick={() => onOpen(item.id)}
      onFocus={() => onFocusRow(item.id)}
      className={cn(
        "relative flex w-full gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-2 focus-visible:-outline-offset-2",
        selected && "bg-accent-soft hover:bg-accent-soft",
      )}
    >
      {/* Unread: a dot plus bold text, and said out loud first. */}
      {unread ? <span aria-hidden className="absolute top-1/2 left-1.5 size-2 -translate-y-1/2 rounded-full bg-accent" /> : null}
      {selected ? <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-accent" /> : null}

      <AuthorAvatar name={item.authorName} url={item.authorAvatarUrl} platform={item.platform} size={40} showPlatform />

      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline gap-2">
          {unread ? <span className="sr-only">Unread. </span> : null}
          <span className={cn("truncate text-sm text-ink", unread ? "font-semibold" : "font-medium")}>{item.authorName}</span>
          {handle ? <span className="hidden min-w-0 truncate text-xs text-ink-3 sm:inline">{handle}</span> : null}
          <time
            dateTime={item.createdAt}
            suppressHydrationWarning
            className={cn("ml-auto shrink-0 text-xs tabular", unread ? "font-semibold text-ink" : "text-ink-3")}
          >
            {formatRelative(item.createdAt, now)}
          </time>
        </span>

        <span className="flex min-w-0 items-center gap-1.5 text-xs text-ink-2">
          <KindIcon aria-hidden className="size-3.5 shrink-0" />
          <span className="shrink-0">{kindLabel(item.platform, item.kind)}</span>
          <span className="min-w-0 truncate sm:max-w-[50%] sm:shrink-0">to {item.accountName}</span>
          {item.contextTitle ? (
            <>
              <span aria-hidden className="hidden text-ink-3 sm:inline">
                ·
              </span>
              <span className="hidden min-w-0 flex-1 truncate sm:inline">
                <span className="sr-only">on </span>
                {item.contextTitle}
              </span>
            </>
          ) : null}
        </span>

        <span className={cn("line-clamp-2 text-sm break-words", unread ? "text-ink" : "text-ink-2")}>
          {answered ? (
            <span className="font-medium text-ink-3">
              <CornerUpLeft aria-hidden className="mr-1 inline size-3.5 align-[-2px]" />
              You:{" "}
            </span>
          ) : null}
          {last ? last.text : item.text}
        </span>
      </span>
    </button>
  );
}
