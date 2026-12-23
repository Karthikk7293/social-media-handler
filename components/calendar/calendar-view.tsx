"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition, type DragEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, LoaderCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { reschedule } from "@/app/actions/posts";
import { formatLocal } from "@/components/posts/local-time";
import { useHydrated, useNow } from "@/components/posts/use-hydrated";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  groupPostsByDay,
  localDayKey,
  monthGrid,
  monthKey,
  monthOf,
  moveToDay,
  parseMonthParam,
  shiftMonth,
  WEEKDAY_LABELS,
  WEEKDAY_NAMES,
  type CalendarDay,
  type MonthRef,
} from "@/lib/posts/calendar";
import type { Post } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CalendarSkeleton } from "./calendar-skeleton";
import { isMovable, POST_ID_MIME, PostChip, type AccountLabel } from "./post-chip";

/**
 * The content calendar. Draws only in the browser, so days and times are in
 * the viewer's timezone. Month grid from md up (with drag to reschedule), a
 * day-by-day list below md.
 */
interface CalendarProps {
  posts: Post[];
  /** Every account the UI knows (real where live, demo elsewhere), for target names. */
  accounts: AccountLabel[];
  monthParam: string | null;
}

export function CalendarView(props: CalendarProps) {
  const hydrated = useHydrated();
  if (!hydrated) return <CalendarSkeleton />;
  return <CalendarBody {...props} />;
}

function monthTitle(ref: MonthRef): string {
  return new Date(ref.year, ref.month, 1).toLocaleDateString("en", { month: "long", year: "numeric" });
}

function fullDate(date: Date): string {
  return date.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function shortDate(date: Date): string {
  return date.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });
}

interface Move {
  id: string;
  scheduledAt: string;
}

function applyMove(state: Post[], move: Move): Post[] {
  return state.map((p) => (p.id === move.id ? { ...p, scheduledAt: move.scheduledAt } : p));
}

function CalendarBody({ posts, accounts, monthParam }: CalendarProps) {
  const nowMs = useNow();
  const now = new Date(nowMs);
  const ref = parseMonthParam(monthParam) ?? monthOf(now);

  const [shownPosts, addMove] = useOptimistic(posts, applyMove);
  const [pending, startTransition] = useTransition();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropKey, setDropKey] = useState<string | null>(null);

  const weeks = monthGrid(ref, now);
  const byDay = groupPostsByDay(shownPosts);
  const title = monthTitle(ref);
  const prev = shiftMonth(ref, -1);
  const next = shiftMonth(ref, 1);

  function movePost(postId: string, dayKey: string) {
    const post = shownPosts.find((p) => p.id === postId);
    if (!post || !isMovable(post) || !post.scheduledAt) return;
    if (localDayKey(new Date(post.scheduledAt)) === dayKey) return;

    const scheduledAt = moveToDay(post.scheduledAt, dayKey);
    const when = formatLocal(scheduledAt, "weekday-datetime");
    // nowMs is at most 30 s old; the server checks the exact time again.
    if (Date.parse(scheduledAt) < nowMs + 60_000) {
      toast.error("That time has already passed", { description: `Open the post to pick a time later than ${when}.` });
      return;
    }

    startTransition(async () => {
      addMove({ id: postId, scheduledAt });
      try {
        const res = await reschedule({ id: postId, scheduledAt });
        if (!res.ok) {
          toast.error("Couldn't move the post", { description: res.error });
        } else if (res.demo) {
          toast(res.message ?? "Demo mode — not saved", {
            description: `Nothing moved. In a live workspace the post would move to ${when}.`,
          });
        } else {
          toast.success(res.message ?? `Moved to ${when}.`);
        }
      } catch {
        toast.error("Couldn't move the post", { description: "Check your connection and try again." });
      }
    });
  }

  const dropHandlers = (day: CalendarDay) =>
    day.isPast
      ? {}
      : {
          onDragOver: (e: DragEvent<HTMLDivElement>) => {
            if (!e.dataTransfer.types.includes(POST_ID_MIME)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            setDropKey(day.key);
          },
          onDragLeave: (e: DragEvent<HTMLDivElement>) => {
            if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
            setDropKey((k) => (k === day.key ? null : k));
          },
          onDrop: (e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            setDropKey(null);
            setDraggingId(null);
            const id = e.dataTransfer.getData(POST_ID_MIME);
            if (id) movePost(id, day.key);
          },
        };

  const chipDrag = {
    onDragStart: (post: Post) => setDraggingId(post.id),
    onDragEnd: () => {
      setDraggingId(null);
      setDropKey(null);
    },
  };

  const listDays = weeks.flat().filter((d) => d.inMonth && (byDay.get(d.key)?.length ?? 0) > 0);

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          <span aria-live="polite" className="inline-flex items-center gap-1 text-xs text-ink-2">
            {pending ? (
              <>
                <LoaderCircle aria-hidden className="size-3.5 animate-spin" />
                Saving…
              </>
            ) : null}
          </span>
        </div>
        <nav aria-label="Change month" className="flex items-center gap-1.5">
          <Link
            href={`/calendar?month=${monthKey(prev)}`}
            className={buttonClass("secondary", "sm", "px-2")}
            aria-label={`Previous month, ${monthTitle(prev)}`}
          >
            <ChevronLeft aria-hidden className="size-4" />
          </Link>
          <Link href="/calendar" className={buttonClass("secondary", "sm")}>
            Today
          </Link>
          <Link
            href={`/calendar?month=${monthKey(next)}`}
            className={buttonClass("secondary", "sm", "px-2")}
            aria-label={`Next month, ${monthTitle(next)}`}
          >
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        </nav>
      </div>
      <p className="mt-1.5 hidden text-xs text-ink-2 md:block">
        Drag a draft or scheduled post to another day to move it, or open it to change the time.
      </p>

      {/* Month grid: md and up */}
      <div className="mt-4 hidden overflow-hidden rounded-lg border border-line md:block">
        <table className="w-full table-fixed border-collapse">
          <caption className="sr-only">Posts in {title}</caption>
          <thead>
            <tr className="bg-surface-2">
              {WEEKDAY_LABELS.map((label, i) => (
                <th key={label} scope="col" className="px-2 py-2 text-left text-xs font-semibold text-ink-2">
                  <abbr title={WEEKDAY_NAMES[i]} className="no-underline">
                    {label}
                  </abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0].key}>
                {week.map((day) => {
                  const dayPosts = byDay.get(day.key) ?? [];
                  const label = fullDate(day.date);
                  return (
                    <td
                      key={day.key}
                      className={cn("border-t border-l border-line p-0 align-top first:border-l-0", !day.inMonth && "bg-surface-2/60")}
                    >
                      <div
                        {...dropHandlers(day)}
                        className={cn(
                          "group flex min-h-28 flex-col gap-1 p-1.5 transition-colors",
                          dropKey === day.key && "bg-accent-soft ring-2 ring-accent ring-inset",
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className={cn("inline-flex items-center gap-1.5 text-xs", day.inMonth ? "text-ink-2" : "text-ink-3")}>
                            <span
                              aria-hidden
                              className={cn(
                                "tabular inline-flex size-6 items-center justify-center rounded-full font-medium",
                                day.isToday && "bg-accent font-semibold text-accent-ink",
                              )}
                            >
                              {day.dayOfMonth}
                            </span>
                            <span className="sr-only">{label}</span>
                            {day.isToday ? <span className="font-semibold text-accent-text">Today</span> : null}
                          </span>
                          {!day.isPast ? (
                            <Link
                              href={`/compose?date=${day.key}`}
                              aria-label={`New post on ${label}`}
                              className="rounded-md p-1 text-ink-3 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-surface-2 hover:text-ink focus-visible:opacity-100 pointer-coarse:opacity-100"
                            >
                              <Plus aria-hidden className="size-3.5" />
                            </Link>
                          ) : null}
                        </div>
                        {dayPosts.length > 0 ? (
                          <ul className="flex flex-col gap-1">
                            {dayPosts.map((post) => (
                              <li key={post.id}>
                                <PostChip post={post} accounts={accounts} dragging={draggingId === post.id} {...chipDrag} />
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Day list: below md */}
      <div className="mt-4 md:hidden">
        {listDays.length === 0 ? (
          <EmptyState
            icon={<CalendarDays aria-hidden className="size-6" />}
            title={`Nothing planned in ${title}`}
            description="Scheduled, published and planned posts show up here by day."
            action={<ButtonLink href="/compose">Write a post</ButtonLink>}
          />
        ) : (
          <div className="flex flex-col gap-5">
            {listDays.map((day) => {
              const headingId = `calendar-day-${day.key}`;
              return (
                <section key={day.key} aria-labelledby={headingId}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 id={headingId} className="text-sm font-semibold text-ink">
                      {shortDate(day.date)}
                      {day.isToday ? <span className="ml-1.5 text-accent-text">· Today</span> : null}
                    </h3>
                    {!day.isPast ? (
                      <Link
                        href={`/compose?date=${day.key}`}
                        aria-label={`New post on ${fullDate(day.date)}`}
                        className={buttonClass("ghost", "sm", "px-2")}
                      >
                        <Plus aria-hidden className="size-4" />
                      </Link>
                    ) : null}
                  </div>
                  <ul className="flex flex-col gap-2">
                    {(byDay.get(day.key) ?? []).map((post) => (
                      <li key={post.id}>
                        <PostChip post={post} accounts={accounts} variant="list" />
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
