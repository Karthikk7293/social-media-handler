"use client";

import { RotateCw, Search, TriangleAlert } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { PlatformIcon } from "@/components/ui/platform-icon";
import type { InboxAccount, InboxFilter, InboxPlatformStatus, UnreadCounts } from "@/lib/inbox/filter";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import type { Platform } from "@/lib/types";
import { cn } from "@/lib/utils";
import { KIND_FILTERS } from "./model";

const chipBase =
  "inline-flex shrink-0 items-center gap-2 rounded-full border font-medium whitespace-nowrap transition-colors " +
  "border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink " +
  "aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink aria-pressed:hover:bg-accent-hover";
const chip = cn(chipBase, "h-9 px-3 text-sm");
const chipSmall = cn(chipBase, "h-8 px-2.5 text-[13px]");

/** Chip rows scroll sideways on phones instead of stacking into many lines. */
const chipRow = "-mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1 sm:m-0 sm:flex-wrap sm:overflow-visible sm:p-0";

function UnreadCount({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <>
      <span
        aria-hidden
        className="min-w-5 rounded-full bg-surface-3 px-1.5 text-center text-xs leading-5 font-semibold text-ink tabular"
      >
        {count > 99 ? "99+" : count}
      </span>
      <span className="sr-only">, {count} unread</span>
    </>
  );
}

export function InboxFilters({
  filter,
  onChange,
  counts,
  statuses,
  searchRef,
  refreshing,
  onRefresh,
}: {
  filter: InboxFilter;
  onChange: (patch: Partial<InboxFilter>) => void;
  counts: UnreadCounts;
  statuses: InboxPlatformStatus[];
  searchRef: Ref<HTMLInputElement>;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const accounts = statuses.flatMap((s) => s.accounts);
  // Only worth a row when it narrows things beyond the platform filter.
  const scopedAccounts = filter.platform === "all" ? accounts : accounts.filter((a) => a.platform === filter.platform);
  const scopedUnread = scopedAccounts.reduce((sum, a) => sum + (counts.byAccount[a.id] ?? 0), 0);

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Platform" className={chipRow}>
        <button type="button" aria-pressed={filter.platform === "all"} className={chip} onClick={() => onChange({ platform: "all" })}>
          All platforms
          <UnreadCount count={counts.total} />
        </button>
        {statuses.map((status) => (
          <PlatformChip
            key={status.platform}
            platform={status.platform}
            pressed={filter.platform === status.platform}
            unread={counts.byPlatform[status.platform]}
            demo={!status.live}
            onClick={() => onChange({ platform: status.platform })}
          />
        ))}
      </div>

      {scopedAccounts.length > 1 ? (
        <div role="group" aria-label="Account" className={chipRow}>
          <button type="button" aria-pressed={filter.account === "all"} className={chipSmall} onClick={() => onChange({ account: "all" })}>
            All accounts
            <UnreadCount count={scopedUnread} />
          </button>
          {scopedAccounts.map((account) => (
            <AccountChip
              key={account.id}
              account={account}
              pressed={filter.account === account.id}
              unread={counts.byAccount[account.id] ?? 0}
              onClick={() => onChange({ account: account.id })}
            />
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div role="group" aria-label="Type" className="inline-flex rounded-lg border border-line bg-surface p-0.5">
          {KIND_FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filter.kind === option.value}
              onClick={() => onChange({ kind: option.value })}
              className="h-8 rounded-md px-2.5 text-sm text-ink-2 transition-colors hover:text-ink aria-pressed:bg-surface-3 aria-pressed:font-semibold aria-pressed:text-ink sm:px-3"
            >
              {option.label}
            </button>
          ))}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink select-none">
          <input
            type="checkbox"
            checked={filter.unreadOnly}
            onChange={(e) => onChange({ unreadOnly: e.target.checked })}
            className="size-4 rounded border-line accent-[var(--accent)]"
          />
          Unread only
        </label>

        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
            <label htmlFor="inbox-search" className="sr-only">
              Search the inbox
            </label>
            <Input
              ref={searchRef}
              id="inbox-search"
              type="search"
              value={filter.query}
              onChange={(e) => onChange({ query: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Escape" && filter.query) {
                  e.preventDefault();
                  onChange({ query: "" });
                }
              }}
              placeholder="Search people, messages, posts"
              autoComplete="off"
              className="pl-9"
            />
          </div>
          <Button
            variant="secondary"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh inbox"
            title="Fetch the latest from every live account"
          >
            <RotateCw aria-hidden className={cn("size-4", refreshing && "animate-spin")} />
            <span className="hidden md:inline">{refreshing ? "Refreshing…" : "Refresh"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

function PlatformChip({
  platform,
  pressed,
  unread,
  demo,
  onClick,
}: {
  platform: Platform;
  pressed: boolean;
  unread: number;
  demo: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-pressed={pressed} className={chip} onClick={onClick}>
      <span aria-hidden className="inline-flex">
        <PlatformIcon platform={platform} size={18} />
      </span>
      {PLATFORM_INFO[platform].name}
      <UnreadCount count={unread} />
      {demo ? (
        <span
          className={cn(
            "rounded-full border px-1.5 text-[10px] leading-4 font-semibold tracking-wide uppercase",
            pressed ? "border-accent-ink/50 text-accent-ink" : "border-warn/60 bg-warn-soft text-ink",
          )}
        >
          <span className="sr-only">, </span>Demo
        </span>
      ) : null}
    </button>
  );
}

function AccountChip({
  account,
  pressed,
  unread,
  onClick,
}: {
  account: InboxAccount;
  pressed: boolean;
  unread: number;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-pressed={pressed} className={chipSmall} onClick={onClick} title={account.handle ?? undefined}>
      <span aria-hidden className="inline-flex">
        <PlatformIcon platform={account.platform} size={16} />
      </span>
      <span className="sr-only">{PLATFORM_INFO[account.platform].name}: </span>
      {account.name}
      <UnreadCount count={unread} />
      {account.error ? (
        <>
          <TriangleAlert aria-hidden className={cn("size-3.5", pressed ? "text-accent-ink" : "text-bad")} />
          <span className="sr-only">, couldn&apos;t be loaded</span>
        </>
      ) : null}
    </button>
  );
}
