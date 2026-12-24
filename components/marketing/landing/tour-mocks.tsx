import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  Heart,
  ImagePlus,
  Leaf,
  MessageCircle,
  PencilLine,
  Send,
} from "lucide-react";
import { PlatformIcon } from "@/components/ui/platform-icon";
import type { Platform } from "@/lib/types";
import { cn } from "@/lib/utils";
import { MockDelta, MockFrame, areaPath, chartPoints, linePath } from "./mock-frame";

/*
 * Static mocks of four app screens for the product tour. Server-rendered HTML
 * built from the design tokens; all content is the demo shop, Lumen & Leaf.
 */

/* ---------- Dashboard / analytics ---------- */

const ENGAGEMENTS = [420, 455, 430, 510, 480, 560, 530, 600, 575, 640, 610, 700, 660, 720, 690, 760, 740, 820, 790, 860, 830, 905];

const TOP_POSTS: { platform: Platform; text: string; engagements: string; views: string }[] = [
  { platform: "instagram", text: "Monstera Monday: repotting a 6-year-old Monstera", engagements: "1.5K", views: "18.7K views" },
  { platform: "youtube", text: "Repotting a root-bound Fiddle Leaf Fig, step by step", engagements: "1.3K", views: "24.1K views" },
  { platform: "facebook", text: "Self-watering pots are back in stock", engagements: "382", views: "9.3K views" },
];

export function DashboardMock() {
  const w = 480;
  const h = 130;
  const points = chartPoints(ENGAGEMENTS, w, h, 10);
  const end = points[points.length - 1];
  return (
    <MockFrame
      label="Analytics in the demo workspace: engagements per day for a sample shop, with its top posts."
      title="Lumen & Leaf · Analytics"
    >
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">All accounts</p>
          <span className="flex rounded-md border border-line p-0.5 text-[11px]">
            <span className="rounded px-2 py-0.5 text-ink-2">7 days</span>
            <span className="rounded bg-surface-2 px-2 py-0.5 font-medium">30 days</span>
            <span className="rounded px-2 py-0.5 text-ink-2">90 days</span>
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-1 border-b border-line text-left">
          {[
            { label: "Views", value: "412K", change: "8.4%" },
            { label: "Engagements", value: "18.2K", change: "5.6%", active: true },
            { label: "Followers", value: "38.5K", change: "2.1%" },
          ].map((m) => (
            <div key={m.label} className={cn("min-w-0 border-b-2 pb-2.5", m.active ? "border-accent" : "border-transparent")}>
              <p className="truncate text-[11px] text-ink-2">{m.label}</p>
              <p className="text-base font-semibold tracking-tight sm:text-lg">{m.value}</p>
              <MockDelta value={m.change} className="text-[11px]" />
            </div>
          ))}
        </div>

        <svg viewBox={`0 0 ${w} ${h}`} className="mt-4 block h-auto w-full overflow-visible">
          {[32, 65, 98].map((y) => (
            <line key={y} x1="0" y1={y} x2={w} y2={y} stroke="var(--chart-grid)" strokeWidth="1" />
          ))}
          <line x1="0" y1={h - 0.5} x2={w} y2={h - 0.5} stroke="var(--chart-axis)" strokeWidth="1" />
          <path d={areaPath(points, h)} fill="var(--chart-1-wash)" />
          <path d={linePath(points)} fill="none" stroke="var(--chart-1)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={end[0]} cy={end[1]} r="4" fill="var(--chart-1)" stroke="var(--surface)" strokeWidth="2" />
        </svg>
        <div className="mt-1 flex justify-between text-[10px] text-ink-3">
          <span>30 days ago</span>
          <span>Today</span>
        </div>

        <p className="mt-5 text-xs font-semibold">Top posts</p>
        <ul className="mt-2 divide-y divide-line">
          {TOP_POSTS.map((p, i) => (
            <li key={p.text} className="flex items-center gap-3 py-2">
              <span className="tabular w-3 text-[11px] text-ink-3">{i + 1}</span>
              <Thumb className="size-8" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs">{p.text}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-2">
                  <PlatformIcon platform={p.platform} size={12} className="rounded-[3px]" />
                  {p.views}
                </span>
              </span>
              <span className="tabular text-right text-xs font-semibold">
                {p.engagements}
                <span className="block text-[10px] font-normal text-ink-3">engagements</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </MockFrame>
  );
}

/** A placeholder photo: a leaf on a soft wash, like the app's demo media. */
function Thumb({ className, large = false }: { className?: string; large?: boolean }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md bg-[linear-gradient(135deg,var(--accent-soft),var(--surface-3))] text-accent-text",
        className,
      )}
    >
      <Leaf className={large ? "size-10 opacity-70" : "size-3.5 opacity-70"} aria-hidden />
    </span>
  );
}

/* ---------- Compose ---------- */

const PICKED: { platform: Platform; name: string; on: boolean }[] = [
  { platform: "instagram", name: "Lumen & Leaf", on: true },
  { platform: "instagram", name: "Leaf Lab Workshops", on: false },
  { platform: "facebook", name: "Lumen & Leaf", on: true },
  { platform: "youtube", name: "Lumen & Leaf", on: false },
  { platform: "x", name: "Lumen & Leaf", on: true },
];

export function ComposeMock() {
  return (
    <MockFrame
      label="The composer in the demo workspace: one post for three accounts, with its own text for X, an Instagram preview and a schedule time."
      title="Lumen & Leaf · Compose"
    >
      <div className="grid sm:grid-cols-[minmax(0,1fr)_12.5rem]">
        <div className="min-w-0 p-4 sm:p-5">
          <p className="text-[11px] font-medium text-ink-2">Post to</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {PICKED.map((a) => (
              <li
                key={`${a.platform}-${a.name}`}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border py-0.5 pr-2 pl-0.5 text-[11px]",
                  a.on ? "border-accent bg-accent-soft font-medium text-ink" : "border-line text-ink-2",
                )}
              >
                <PlatformIcon platform={a.platform} size={16} className="rounded-full" />
                {a.name}
                {a.on ? <Check className="size-3 text-accent-text" aria-hidden /> : null}
              </li>
            ))}
          </ul>

          <div className="mt-4 flex gap-4 border-b border-line text-[11px]">
            <span className="border-b-2 border-accent pb-1.5 font-medium">All platforms</span>
            <span className="pb-1.5 text-ink-2">Instagram</span>
            <span className="pb-1.5 text-ink-2">Facebook</span>
            <span className="flex items-center gap-1 pb-1.5 text-ink-2">
              X <span className="tabular rounded bg-surface-2 px-1 text-[10px]">168/280</span>
            </span>
          </div>

          <div className="mt-3 rounded-lg border border-line p-3 text-xs leading-relaxed">
            Self-watering pots are back in stock 🌱 Three sizes, four colours, and they keep a Pothos happy for two weeks while
            you&rsquo;re away.
            <span className="ml-0.5 inline-block h-3.5 w-px translate-y-0.5 bg-accent" />
            <span className="tabular mt-2 block text-right text-[10px] text-ink-3">142 / 2,200</span>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <Thumb className="size-11" />
            <Thumb className="size-11" />
            <span className="flex size-11 items-center justify-center rounded-md border border-dashed border-line-strong text-ink-3">
              <ImagePlus className="size-4" aria-hidden />
            </span>
            <span className="ml-1 text-[11px] text-ink-2">Carousel · 2 photos</span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <span className="flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-[11px]">
              <CalendarClock className="size-3.5 text-ink-2" aria-hidden />
              Thu, 10:30 AM
            </span>
            <span className="ml-auto rounded-md border border-line px-2.5 py-1 text-[11px] font-medium">Save draft</span>
            <span className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-ink">Schedule</span>
          </div>
        </div>

        <div className="hidden border-l border-line bg-surface-2 p-4 sm:block">
          <p className="text-[11px] font-medium text-ink-2">Preview</p>
          <div className="mt-2 overflow-hidden rounded-lg border border-line bg-surface">
            <div className="flex items-center gap-1.5 px-2 py-1.5">
              <span className="flex size-5 items-center justify-center rounded-full bg-accent-soft text-[8px] font-bold text-accent-text">LL</span>
              <span className="text-[10px] font-semibold">lumenandleaf</span>
              <PlatformIcon platform="instagram" size={12} className="ml-auto rounded-[3px]" />
            </div>
            <Thumb className="aspect-square w-full rounded-none" large />
            <div className="flex gap-2 px-2 pt-1.5 text-ink-2">
              <Heart className="size-3" aria-hidden />
              <MessageCircle className="size-3" aria-hidden />
              <Send className="size-3" aria-hidden />
            </div>
            <p className="line-clamp-3 px-2 pt-1 pb-2 text-[10px] leading-snug">
              <span className="font-semibold">lumenandleaf</span> Self-watering pots are back in stock 🌱 Three sizes, four
              colours…
            </p>
          </div>
        </div>
      </div>
    </MockFrame>
  );
}

/* ---------- Calendar ---------- */

type ChipStatus = "published" | "scheduled" | "draft";

interface Chip {
  time: string;
  platforms: Platform[];
  text: string;
  status: ChipStatus;
}

/** Two weeks, Monday first. Day numbers only: the mock has no month. */
const WEEKS: { day: number; today?: boolean; chips: Chip[] }[][] = [
  [
    { day: 7, chips: [{ time: "9:30", platforms: ["instagram", "facebook"], text: "Monstera Monday", status: "published" }] },
    { day: 8, chips: [] },
    { day: 9, chips: [{ time: "18:00", platforms: ["youtube"], text: "Repotting a Fiddle Leaf Fig", status: "published" }] },
    { day: 10, today: true, chips: [{ time: "12:15", platforms: ["x"], text: "Holiday shipping update", status: "published" }] },
    { day: 11, chips: [{ time: "10:30", platforms: ["instagram", "facebook", "x"], text: "Self-watering pots are back", status: "scheduled" }] },
    { day: 12, chips: [{ time: "8:00", platforms: ["instagram"], text: "Story: market today", status: "scheduled" }] },
    { day: 13, chips: [] },
  ],
  [
    { day: 14, chips: [{ time: "9:30", platforms: ["instagram", "facebook"], text: "Monstera Monday", status: "scheduled" }] },
    { day: 15, chips: [] },
    { day: 16, chips: [{ time: "17:00", platforms: ["youtube"], text: "Short: propagating Pothos", status: "scheduled" }] },
    { day: 17, chips: [{ time: "", platforms: ["instagram"], text: "Terrarium class reel", status: "draft" }] },
    { day: 18, chips: [] },
    { day: 19, chips: [{ time: "11:00", platforms: ["facebook"], text: "Workshop sign-ups open", status: "scheduled" }] },
    { day: 20, chips: [] },
  ],
];

const STATUS_STYLE: Record<ChipStatus, { icon: typeof Clock; className: string }> = {
  published: { icon: CircleCheck, className: "border-l-good bg-good-soft" },
  scheduled: { icon: Clock, className: "border-l-accent bg-accent-soft" },
  draft: { icon: PencilLine, className: "border-l-line-strong bg-surface-2" },
};

export function CalendarMock() {
  return (
    <MockFrame
      label="The content calendar in the demo workspace: two weeks of published, scheduled and draft posts for a sample shop."
      title="Lumen & Leaf · Calendar"
    >
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1 text-ink-2">
            <ChevronLeft className="size-4" aria-hidden />
            <ChevronRight className="size-4" aria-hidden />
          </span>
          <p className="text-sm font-semibold">This month</p>
          <span className="ml-auto flex flex-wrap gap-3 text-[11px] text-ink-2">
            <span className="flex items-center gap-1">
              <CircleCheck className="size-3 text-good" aria-hidden />
              Published
            </span>
            <span className="flex items-center gap-1">
              <Clock className="size-3 text-accent-text" aria-hidden />
              Scheduled
            </span>
            <span className="flex items-center gap-1">
              <PencilLine className="size-3" aria-hidden />
              Draft
            </span>
          </span>
        </div>

        <div className="mt-4 grid grid-cols-7 border-t border-l border-line text-[10px]">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <div key={d} className="border-r border-b border-line bg-surface-2 px-1.5 py-1 text-ink-2">
              {d}
            </div>
          ))}
          {WEEKS.flat().map((cell) => (
            <div key={cell.day} className="min-h-[5.5rem] min-w-0 border-r border-b border-line p-1 sm:min-h-[6.5rem] sm:p-1.5">
              <span
                className={cn(
                  "tabular flex size-5 items-center justify-center rounded-full",
                  cell.today ? "bg-accent font-semibold text-accent-ink" : "text-ink-2",
                )}
              >
                {cell.day}
              </span>
              <div className="mt-1 flex flex-col gap-1">
                {cell.chips.map((chip) => {
                  const s = STATUS_STYLE[chip.status];
                  return (
                    <div key={chip.text} className={cn("min-w-0 rounded border-l-2 px-1 py-0.5 leading-tight", s.className)}>
                      <span className="flex items-center gap-0.5">
                        <s.icon className="hidden size-2.5 shrink-0 sm:block" aria-hidden />
                        {chip.time ? <span className="tabular hidden font-medium sm:inline">{chip.time}</span> : null}
                        <span className="flex -space-x-0.5 sm:ml-auto">
                          {chip.platforms.map((p) => (
                            <PlatformIcon key={p} platform={p} size={11} className="rounded-[3px] ring-1 ring-surface" />
                          ))}
                        </span>
                      </span>
                      <span className="mt-0.5 hidden truncate text-ink md:block">{chip.text}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </MockFrame>
  );
}

/* ---------- Inbox ---------- */

interface InboxRow {
  platform: Platform;
  author: string;
  kind: string;
  text: string;
  ago: string;
  unread?: boolean;
  selected?: boolean;
}

const INBOX: InboxRow[] = [
  { platform: "instagram", author: "Maya", kind: "Comment", text: "Is this the same pot size you sell in the shop? I want one for my Monstera 😍", ago: "25m", unread: true, selected: true },
  { platform: "facebook", author: "Emily Tran", kind: "Message", text: "Is the snake plant safe for cats?", ago: "1h", unread: true },
  { platform: "x", author: "Ollie Park", kind: "Mention", text: "@lumenandleaf just got my first ever plant delivery and the care card made my day 🌿", ago: "3h" },
  { platform: "youtube", author: "Kenji Watanabe", kind: "Comment", text: "Could you do one on propagating ZZ plants? Mine are taking forever.", ago: "5h", unread: true },
  { platform: "instagram", author: "Freya", kind: "Message", text: "Do you run private workshops for hen parties? We'd be about 12 people.", ago: "1d" },
];

function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("");
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-surface-3 font-semibold text-ink-2", className)}>
      {initials}
    </span>
  );
}

export function InboxMock() {
  const selected = INBOX[0];
  return (
    <MockFrame
      label="The unified inbox in the demo workspace: comments, messages and mentions from four platforms, with a reply being written."
      title="Lumen & Leaf · Inbox"
    >
      <div className="grid sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        <div className="min-w-0 border-line sm:border-r">
          <div className="flex gap-1.5 overflow-hidden border-b border-line px-3 py-2.5 text-[11px]">
            <span className="rounded-full bg-ink px-2 py-0.5 font-medium text-plane">All</span>
            <span className="rounded-full border border-line px-2 py-0.5 text-ink-2">Unread 3</span>
            <span className="rounded-full border border-line px-2 py-0.5 text-ink-2">Comments</span>
            <span className="rounded-full border border-line px-2 py-0.5 text-ink-2">Messages</span>
          </div>
          <ul>
            {INBOX.map((item) => (
              <li
                key={item.author}
                className={cn("flex gap-2.5 border-b border-line px-3 py-2.5 last:border-b-0", item.selected && "bg-accent-soft")}
              >
                <span className="relative">
                  <Avatar name={item.author} className="size-7 text-[10px]" />
                  <PlatformIcon platform={item.platform} size={13} className="absolute -right-1 -bottom-1 rounded-[3px] ring-2 ring-surface" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[11px]">
                    <span className={cn("truncate", item.unread ? "font-semibold" : "font-medium")}>{item.author}</span>
                    <span className="shrink-0 text-ink-3">{item.kind}</span>
                    <span className="ml-auto shrink-0 text-ink-3">{item.ago}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-1 text-[11px] text-ink-2">{item.text}</span>
                </span>
                {item.unread ? <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" /> : null}
              </li>
            ))}
          </ul>
        </div>

        <div className="hidden min-w-0 flex-col p-4 sm:flex">
          <div className="flex items-center gap-2">
            <Avatar name={selected.author} className="size-8 text-[11px]" />
            <span className="min-w-0">
              <span className="block text-xs font-semibold">Maya · @maya.grows</span>
              <span className="flex items-center gap-1 text-[11px] text-ink-2">
                <PlatformIcon platform="instagram" size={11} className="rounded-[3px]" />
                Comment on “Monstera Monday”
              </span>
            </span>
          </div>
          <p className="mt-4 rounded-xl rounded-tl-sm bg-surface-2 px-3 py-2 text-xs leading-relaxed">{selected.text}</p>
          <div className="mt-auto pt-6">
            <div className="rounded-lg border border-accent p-2.5 shadow-[0_0_0_3px_var(--accent-soft)]">
              <p className="text-xs leading-relaxed">
                Yes! It&rsquo;s our 21 cm terracotta pot, back in the shop this week 🌿
                <span className="ml-0.5 inline-block h-3.5 w-px translate-y-0.5 bg-accent" />
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <span className="flex items-center gap-1 text-[10px] text-ink-2">
                  Reply as
                  <PlatformIcon platform="instagram" size={11} className="rounded-[3px]" />
                  Lumen &amp; Leaf
                </span>
                <span className="ml-auto flex items-center gap-1 rounded-md bg-accent px-2 py-1 text-[10px] font-medium text-accent-ink">
                  <Send className="size-3" aria-hidden />
                  Reply
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </MockFrame>
  );
}
