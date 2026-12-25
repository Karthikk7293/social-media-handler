"use client";

import { CheckCheck, Inbox, SearchX } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { markReadAction, refreshInboxAction, replyAction } from "@/app/actions/inbox";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  DEFAULT_FILTER,
  filterInbox,
  isFilterActive,
  platformOfId,
  sortNewestFirst,
  unreadCounts,
  updateFilter,
  type InboxAccount,
  type InboxFilter,
  type InboxPlatformStatus,
} from "@/lib/inbox/filter";
import type { AccountId, ActionResult, InboxItem, InboxReply, Platform } from "@/lib/types";
import { cn } from "@/lib/utils";
import { InboxDetail } from "./inbox-detail";
import { InboxFilters } from "./inbox-filters";
import { InboxList } from "./inbox-list";
import type { SendState, ThreadReply, ViewItem } from "./model";

/** A reply written in this browser. "sent" ones disappear once the platform returns them. */
interface LocalReply extends InboxReply {
  key: string;
  status: "sending" | "demo" | "sent";
}

/** Changes made here that the server data doesn't show (yet, or ever, for demo items). */
interface Override {
  read?: boolean;
  replies?: LocalReply[];
}

const OFFLINE = "Couldn't reach the server. Check your connection and try again.";
/** Tailwind's lg breakpoint, where list and conversation sit side by side. */
const LG_QUERY = "(min-width: 64rem)";

function mergeItem(item: InboxItem, override: Override | undefined, demo: boolean, accountName: string): ViewItem {
  const server: ThreadReply[] = item.replies.map((reply, i) => ({ ...reply, key: `server-${i}` }));
  const local: ThreadReply[] = (override?.replies ?? [])
    .filter((l) => !(l.status === "sent" && item.replies.some((s) => s.fromUs && s.text.trim() === l.text.trim())))
    .map(({ status, ...reply }) => ({ ...reply, status: status === "sent" ? undefined : status }));
  return { ...item, read: override?.read ?? item.read, replies: [...server, ...local], demo, accountName };
}

function patch(prev: Record<string, Override>, ids: readonly string[], change: (o: Override) => Override): Record<string, Override> {
  const next = { ...prev };
  for (const id of ids) next[id] = change(next[id] ?? {});
  return next;
}

/** "Now" for relative times: the server's clock first (so hydration matches), then ticking each minute. */
function useNow(initialIso: string): Date {
  const [now, setNow] = useState(() => new Date(initialIso));
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function InboxView({
  items,
  statuses,
  nowIso,
  initialPlatform,
  initialAccountId,
  initialItemId,
  signInHref = null,
}: {
  items: InboxItem[];
  statuses: InboxPlatformStatus[];
  nowIso: string;
  initialPlatform: Platform | null;
  initialAccountId: AccountId | null;
  initialItemId: string | null;
  /** Set for a visitor trying the demo: prompts to connect an account ask them to sign in instead. */
  signInHref?: string | null;
}) {
  const [filter, setFilter] = useState<InboxFilter>(() => {
    const known = statuses.some((s) => s.accounts.some((a) => a.id === initialAccountId));
    return updateFilter(DEFAULT_FILTER, {
      platform: initialPlatform ?? "all",
      ...(initialAccountId && known ? { account: initialAccountId } : {}),
    });
  });
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    initialItemId && items.some((i) => i.id === initialItemId) ? initialItemId : null,
  );
  const [focusId, setFocusId] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sendStates, setSendStates] = useState<Record<string, SendState>>({});
  const [announcement, setAnnouncement] = useState("");
  const [refreshing, startRefresh] = useTransition();
  const now = useNow(nowIso);

  const rows = useRef(new Map<string, HTMLButtonElement>());
  const searchRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  /** Where focus goes after the next render (opening or closing a conversation). */
  const pendingFocus = useRef<"detail" | { row: string } | null>(null);

  const statusOf = useMemo(() => new Map(statuses.map((s) => [s.platform, s])), [statuses]);
  const accountOf = useMemo(
    () => new Map<AccountId, InboxAccount>(statuses.flatMap((s) => s.accounts.map((a) => [a.id, a] as const))),
    [statuses],
  );
  const merged = useMemo(
    () =>
      items.map((item) =>
        mergeItem(
          item,
          overrides[item.id],
          statusOf.get(item.platform)?.live !== true,
          accountOf.get(item.accountId)?.name ?? "your account",
        ),
      ),
    [items, overrides, statusOf, accountOf],
  );
  const counts = useMemo(() => unreadCounts(merged), [merged]);
  const visible = useMemo(
    () => sortNewestFirst(filterInbox(merged, filter, { keepIds: selectedId ? [selectedId] : [] })),
    [merged, filter, selectedId],
  );
  const selected = selectedId ? (merged.find((i) => i.id === selectedId) ?? null) : null;
  const unreadInView = visible.filter((i) => !i.read);
  const filtering = isFilterActive(filter);
  const tabStopId =
    focusId && visible.some((i) => i.id === focusId)
      ? focusId
      : selected && visible.some((i) => i.id === selected.id)
        ? selected.id
        : (visible[0]?.id ?? null);

  /* ---------- Focus ---------- */

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    if (target === "detail") {
      headingRef.current?.focus();
    } else {
      const row = rows.current.get(target.row) ?? document.querySelector<HTMLElement>('[id^="inbox-row-"]');
      row?.focus();
    }
  });

  function registerRow(id: string, el: HTMLButtonElement | null) {
    if (el) rows.current.set(id, el);
    else rows.current.delete(id);
  }

  /* ---------- Read state ---------- */

  async function saveRead(ids: string[], read: boolean, before: Map<string, boolean | undefined>) {
    for (let start = 0; start < ids.length; start += 200) {
      const chunk = ids.slice(start, start + 200);
      let result: ActionResult<{ saved: number }>;
      try {
        result = await markReadAction(chunk, read);
      } catch {
        result = { ok: false, error: OFFLINE };
      }
      if (!result.ok) {
        // Put back what this browser showed before, for everything not saved yet.
        setOverrides((prev) => {
          const next = { ...prev };
          for (const id of ids.slice(start)) next[id] = { ...next[id], read: before.get(id) };
          return next;
        });
        toast.error(`Couldn't update the read state. ${result.error}`);
        return;
      }
    }
  }

  function updateRead(targets: ViewItem[], read: boolean, announce?: string) {
    const changing = targets.filter((t) => t.read !== read);
    if (changing.length === 0) return;
    const ids = changing.map((t) => t.id);
    const before = new Map(ids.map((id) => [id, overrides[id]?.read]));
    setOverrides((prev) => patch(prev, ids, (o) => ({ ...o, read })));
    if (announce) setAnnouncement(announce);
    // Demo items only change here; live ones are saved.
    const liveIds = changing.filter((t) => !t.demo).map((t) => t.id);
    if (liveIds.length > 0) void saveRead(liveIds, read, before);
  }

  function markAllRead() {
    const n = unreadInView.length;
    updateRead(unreadInView, true, `Marked ${n} ${n === 1 ? "conversation" : "conversations"} as read.`);
  }

  /* ---------- Opening and moving ---------- */

  function openItem(id: string) {
    const item = merged.find((i) => i.id === id);
    if (!item) return;
    setFocusId(id);
    if (id === selectedId) {
      headingRef.current?.focus();
      return;
    }
    pendingFocus.current = "detail";
    setSelectedId(id);
    if (!item.read) updateRead([item], true);
  }

  function closeDetail() {
    if (!selectedId) return;
    pendingFocus.current = { row: selectedId };
    setSelectedId(null);
  }

  function move(delta: 1 | -1) {
    if (visible.length === 0) return;
    let activeId: string | null = null;
    for (const [id, el] of rows.current) if (el === document.activeElement) activeId = id;
    activeId ??= focusId ?? selectedId;
    const index = activeId ? visible.findIndex((i) => i.id === activeId) : -1;
    const nextIndex =
      index === -1 ? (delta === 1 ? 0 : visible.length - 1) : Math.min(Math.max(index + delta, 0), visible.length - 1);
    const next = visible[nextIndex];
    const row = rows.current.get(next.id);
    // On small screens the list is hidden while a conversation is open: open the next one instead.
    if (row && row.offsetParent !== null) row.focus();
    else openItem(next.id);
  }

  /* ---------- Keyboard shortcuts: j/k move, / search, r reply, Esc back (small screens) ---------- */

  const onShortcut = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    onShortcut.current = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "j" || e.key === "k") {
        e.preventDefault();
        move(e.key === "j" ? 1 : -1);
      } else if (e.key === "r" && selected) {
        e.preventDefault();
        replyRef.current?.focus();
      } else if (e.key === "Escape" && selected && !window.matchMedia(LG_QUERY).matches) {
        e.preventDefault();
        closeDetail();
      }
    };
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onShortcut.current(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  /* ---------- Replying ---------- */

  function changeDraft(id: string, text: string) {
    setDrafts((prev) => ({ ...prev, [id]: text }));
    setSendStates((prev) => {
      if (!prev[id] || prev[id].state === "sending") return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  async function sendReply(item: ViewItem, text: string) {
    const id = item.id;
    const key = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const local: LocalReply = {
      key,
      authorName: item.accountName,
      text,
      createdAt: new Date().toISOString(),
      fromUs: true,
      status: "sending",
    };
    setOverrides((prev) => patch(prev, [id], (o) => ({ ...o, replies: [...(o.replies ?? []), local] })));
    setDrafts((prev) => ({ ...prev, [id]: "" }));
    setSendStates((prev) => ({ ...prev, [id]: { state: "sending" } }));

    let result: ActionResult<{ reply: InboxReply }>;
    try {
      result = await replyAction({ itemId: id, accountId: item.accountId, kind: item.kind, replyTarget: item.replyTarget, text });
    } catch {
      result = { ok: false, error: OFFLINE };
    }

    if (!result.ok) {
      const error = result.error;
      setOverrides((prev) => patch(prev, [id], (o) => ({ ...o, replies: (o.replies ?? []).filter((r) => r.key !== key) })));
      setDrafts((prev) => (prev[id] ? prev : { ...prev, [id]: text }));
      setSendStates((prev) => ({ ...prev, [id]: { state: "error", message: error } }));
      toast.error(error);
      return;
    }

    const demo = result.demo;
    const message = result.message ?? (demo ? "Demo: the reply wasn't sent." : "Reply sent.");
    const sentAt = result.data?.reply.createdAt;
    setOverrides((prev) =>
      patch(prev, [id], (o) => ({
        ...o,
        read: true,
        replies: (o.replies ?? []).map((r) =>
          r.key === key ? { ...r, status: demo ? "demo" : "sent", createdAt: sentAt ?? r.createdAt } : r,
        ),
      })),
    );
    setSendStates((prev) => ({ ...prev, [id]: { state: "sent", demo, message } }));
    if (demo) toast.info(message);
    else toast.success(message);
  }

  /* ---------- Refresh ---------- */

  function refresh() {
    startRefresh(async () => {
      let result: ActionResult;
      try {
        result = await refreshInboxAction();
      } catch {
        result = { ok: false, error: OFFLINE };
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      // Live items now come straight from the platforms: drop what this browser was holding for them.
      startRefresh(() => {
        setOverrides((prev) => {
          const next: Record<string, Override> = {};
          for (const [id, o] of Object.entries(prev)) {
            const platform = platformOfId(id);
            const live = platform !== null && statusOf.get(platform)?.live === true;
            next[id] = live ? { replies: (o.replies ?? []).filter((r) => r.status === "sending") } : o;
          }
          return next;
        });
      });
      setAnnouncement("Inbox refreshed.");
    });
  }

  /* ---------- Render ---------- */

  const summary = filtering
    ? `${visible.length} of ${merged.length} shown · ${unreadInView.length} unread`
    : `${merged.length} ${merged.length === 1 ? "conversation" : "conversations"} · ${counts.total} unread`;

  return (
    <div className="flex flex-col gap-4">
      <div className={cn(selected && "hidden lg:block")}>
        <InboxFilters
          filter={filter}
          onChange={(change) => setFilter((prev) => updateFilter(prev, change))}
          counts={counts}
          statuses={statuses}
          searchRef={searchRef}
          refreshing={refreshing}
          onRefresh={refresh}
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface lg:grid lg:h-[calc(100dvh-19rem)] lg:min-h-[34rem] lg:grid-cols-[minmax(19rem,26rem)_minmax(0,1fr)]">
        <section
          aria-label="Conversation list"
          className={cn("min-h-0 flex-col lg:flex lg:border-r lg:border-line", selected ? "hidden" : "flex")}
        >
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
            <p className="text-xs text-ink-2 tabular">{summary}</p>
            {unreadInView.length > 0 ? (
              <Button variant="ghost" size="sm" onClick={markAllRead} className="-mr-2">
                <CheckCheck aria-hidden className="size-4" />
                Mark all read
              </Button>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {merged.length === 0 ? (
              <EmptyState
                icon={<Inbox className="size-8" aria-hidden />}
                title="Your inbox is empty"
                description="New comments, direct messages and mentions from your connected accounts show up here."
                action={
                  signInHref ? (
                    <ButtonLink href={signInHref} variant="secondary" size="sm">
                      Sign in to see your own inbox
                    </ButtonLink>
                  ) : (
                    <ButtonLink href="/accounts?connect=1" variant="secondary" size="sm">
                      Add an account
                    </ButtonLink>
                  )
                }
              />
            ) : visible.length === 0 ? (
              <EmptyState
                icon={<SearchX className="size-8" aria-hidden />}
                title="Nothing matches these filters"
                description={
                  filter.unreadOnly ? "You're all caught up here. Try showing read conversations too." : "Try another word, platform or account."
                }
                action={
                  <Button variant="secondary" size="sm" onClick={() => setFilter(DEFAULT_FILTER)}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <InboxList
                items={visible}
                selectedId={selectedId}
                tabStopId={tabStopId}
                now={now}
                onOpen={openItem}
                onFocusRow={setFocusId}
                registerRow={registerRow}
              />
            )}
          </div>

          <p className="hidden border-t border-line px-4 py-2 text-xs text-ink-3 lg:block">
            <kbd className="font-sans font-semibold">j</kbd>/<kbd className="font-sans font-semibold">k</kbd> move ·{" "}
            <kbd className="font-sans font-semibold">Enter</kbd> open · <kbd className="font-sans font-semibold">r</kbd> reply ·{" "}
            <kbd className="font-sans font-semibold">/</kbd> search
          </p>
        </section>

        <section aria-label="Selected conversation" className={cn("min-h-0 flex-col lg:flex", selected ? "flex" : "hidden")}>
          {selected ? (
            <InboxDetail
              key={selected.id}
              item={selected}
              status={statusOf.get(selected.platform)}
              now={now}
              headingRef={headingRef}
              textareaRef={replyRef}
              draft={drafts[selected.id] ?? ""}
              onDraftChange={(text) => changeDraft(selected.id, text)}
              onSend={(text) => void sendReply(selected, text)}
              sendState={sendStates[selected.id]}
              onToggleRead={() => updateRead([selected], !selected.read, selected.read ? "Marked as unread." : "Marked as read.")}
              onBack={closeDetail}
            />
          ) : (
            <EmptyState
              className="flex-1"
              icon={<Inbox className="size-8" aria-hidden />}
              title="Pick a conversation"
              description="Choose one from the list to read the whole thread and reply."
            />
          )}
        </section>
      </div>

      {/* Screen reader updates: how many results a filter leaves (only when that changes), and action outcomes. */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {filtering ? `${visible.length} ${visible.length === 1 ? "conversation" : "conversations"} match.` : ""}
      </p>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
