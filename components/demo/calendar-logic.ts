import type { Platform } from "./platforms";

/*
 * The calendar demo's data and rules, kept free of React so tests/demo-calendar.test.ts can run
 * them under plain Node. Everything here is fixed sample data: three weeks without a year, and a
 * fixed "today", so the server and the browser always render the same thing.
 */

export type Status = "published" | "scheduled" | "draft" | "failed" | "partial" | "publishing";
export type Format = "Post" | "Reel" | "Story" | "Short";

export interface Post {
  readonly id: string;
  /** 0 … DAY_COUNT - 1, counted from Monday, Mar 2. */
  readonly day: number;
  /** 24-hour "HH:MM". */
  readonly time: string;
  readonly title: string;
  readonly format: Format;
  readonly platforms: readonly Platform[];
  readonly status: Status;
  /** Accounts the post failed on (failed and partly published posts). */
  readonly failedOn?: readonly Platform[];
  /** Why it failed, in a few words. */
  readonly note?: string;
}

export const DAY_COUNT = 21;
/** Wednesday, Mar 11. */
export const TODAY = 9;
const FIRST_DATE = 2;
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const WEEKDAYS_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

export const RANGE_LABEL = `Mar ${FIRST_DATE} – Mar ${FIRST_DATE + DAY_COUNT - 1}`;
export const MAX_NEW_DRAFTS = 3;

export const PAST_MESSAGE = "Past days can't take new posts";
export const LOCKED_MESSAGE = "Published posts stay on the day they went out";
export const PUBLISHING_MESSAGE = "This post is going out right now";
export const END_MESSAGE = "That's the last day in this view";

/** Today's post that goes out on its own once the calendar has come into view. */
export const LIVE_POST_ID = "new-arrivals";
/**
 * The entrance timeline's gaps in milliseconds: the chips finish dropping in, then the live post
 * starts publishing, then it's published. Steps are the LIVE_STEP values.
 */
export const TIMELINE_DELAYS: readonly number[] = [1500, 400, 1500];
export const LIVE_STEP = { entered: 1, publishing: 2, published: 3 } as const;

export const STATUS_LABEL: Record<Status, string> = {
  published: "Published",
  scheduled: "Scheduled",
  draft: "Draft",
  failed: "Failed",
  partial: "Partly published",
  publishing: "Publishing",
};

/** The sample plant shop's three weeks. Past days hold what went out; today onwards, the plan. */
export const SAMPLE_POSTS: readonly Post[] = [
  { id: "monstera", day: 0, time: "09:00", title: "Monstera care basics", format: "Post", platforms: ["instagram", "facebook"], status: "published" },
  { id: "repotting", day: 1, time: "18:30", title: "Repotting in 60 seconds", format: "Short", platforms: ["youtube"], status: "published" },
  { id: "spring-sale", day: 3, time: "12:00", title: "Spring sale teaser", format: "Post", platforms: ["x"], status: "failed", failedOn: ["x"], note: "X needs reconnecting" },
  { id: "weekend-hours", day: 4, time: "17:00", title: "Weekend opening hours", format: "Story", platforms: ["instagram", "facebook"], status: "published" },
  { id: "plant-clinic", day: 6, time: "10:00", title: "Sunday plant clinic", format: "Post", platforms: ["instagram", "facebook", "x"], status: "partial", failedOn: ["x"], note: "X needs reconnecting" },
  { id: "fern", day: 7, time: "08:30", title: "Fern of the week", format: "Post", platforms: ["instagram", "x"], status: "published" },
  { id: "greenhouse", day: 8, time: "19:00", title: "Behind the greenhouse", format: "Reel", platforms: ["instagram", "facebook"], status: "published" },
  { id: LIVE_POST_ID, day: 9, time: "12:00", title: "New arrivals: calatheas", format: "Post", platforms: ["instagram", "facebook", "x"], status: "scheduled" },
  { id: "workshop-countdown", day: 9, time: "17:30", title: "Workshop countdown", format: "Reel", platforms: ["instagram", "facebook"], status: "scheduled" },
  { id: "terrarium", day: 12, time: "09:30", title: "Terrarium workshop today", format: "Story", platforms: ["instagram", "facebook"], status: "scheduled" },
  { id: "watering-myths", day: 15, time: "16:00", title: "Watering myths", format: "Short", platforms: ["youtube"], status: "draft" },
  { id: "spring", day: 18, time: "09:00", title: "First day of spring 🌱", format: "Post", platforms: ["instagram", "facebook", "x"], status: "scheduled" },
  { id: "greenhouse-tour", day: 19, time: "11:00", title: "Customer greenhouse tour", format: "Reel", platforms: ["instagram"], status: "draft" },
];

export function dateOf(day: number): number {
  return FIRST_DATE + day;
}

/** "Thu, Mar 12" */
export function dayLabel(day: number): string {
  return `${WEEKDAYS[day % 7]}, Mar ${dateOf(day)}`;
}

/** "Thursday, March 12" */
export function dayLongLabel(day: number): string {
  return `${WEEKDAYS_LONG[day % 7]}, March ${dateOf(day)}`;
}

export function isPast(day: number): boolean {
  return day < TODAY;
}

/** Only plans move: scheduled posts and drafts. */
export function canMove(status: Status): boolean {
  return status === "scheduled" || status === "draft";
}

/** The status to show: today's live post follows the entrance timeline while it's still planned. */
export function displayStatus(post: Post, step: number): Status {
  if (post.id !== LIVE_POST_ID || post.day !== TODAY || post.status !== "scheduled") return post.status;
  if (step >= LIVE_STEP.published) return "published";
  if (step >= LIVE_STEP.publishing) return "publishing";
  return "scheduled";
}

/** One list per day, each sorted by time. */
export function postsByDay(posts: readonly Post[]): Post[][] {
  const days: Post[][] = Array.from({ length: DAY_COUNT }, () => []);
  for (const post of posts) {
    if (post.day >= 0 && post.day < DAY_COUNT) days[post.day].push(post);
  }
  for (const list of days) {
    list.sort((a, b) => (a.time === b.time ? a.id.localeCompare(b.id) : a.time < b.time ? -1 : 1));
  }
  return days;
}

/** Each post's place in reading order (day by day), for the entrance stagger. */
export function staggerOrder(days: readonly (readonly Post[])[]): Map<string, number> {
  const order = new Map<string, number>();
  for (const list of days) {
    for (const post of list) order.set(post.id, order.size);
  }
  return order;
}

/** A new list with the post on its new day; the input is left as it was. */
export function movePost(posts: readonly Post[], id: string, day: number): Post[] {
  return posts.map((post) => (post.id === id ? { ...post, day } : post));
}

export type DropOutcome = "moved" | "same" | "past" | "locked" | "outside";

export function dropOutcome(post: Post, status: Status, target: number | null): DropOutcome {
  if (!canMove(status)) return "locked";
  if (target === null || target < 0 || target >= DAY_COUNT) return "outside";
  if (target === post.day) return "same";
  if (target < TODAY) return "past";
  return "moved";
}

/**
 * Where an arrow key takes a held post: Left/Right a day, Up/Down a week. A step into the past or
 * beyond the last day stays put and says why. Other keys return null.
 */
export function stepTarget(
  from: number,
  key: string,
): { day: number; blocked: "past" | "end" | null } | null {
  let step: number;
  switch (key) {
    case "ArrowLeft":
      step = -1;
      break;
    case "ArrowRight":
      step = 1;
      break;
    case "ArrowUp":
      step = -7;
      break;
    case "ArrowDown":
      step = 7;
      break;
    default:
      return null;
  }
  const next = from + step;
  if (next < TODAY) return { day: from, blocked: "past" };
  if (next >= DAY_COUNT) return { day: from, blocked: "end" };
  return { day: next, blocked: null };
}

export function moveMessage(post: Post, day: number): string {
  return `Moved ‘${post.title}’ to ${dayLabel(day)}`;
}

/** A blank draft for the "+" on an empty day. `n` counts from 1. */
export function newDraft(day: number, n: number): Post {
  return {
    id: `new-draft-${n}`,
    day,
    time: "12:00",
    title: "New draft",
    format: "Post",
    platforms: ["instagram", "facebook"],
    status: "draft",
  };
}

/** "Instagram", "Instagram and X", "Instagram, Facebook and X" */
export function joinList(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function accounts(n: number): string {
  return n === 1 ? "1 account" : `${n} accounts`;
}

/** The popover's one-line status. */
export function statusLine(post: Post, status: Status, nameOf: (platform: Platform) => string): string {
  const n = post.platforms.length;
  switch (status) {
    case "published":
      return `Published on ${accounts(n)}`;
    case "scheduled":
      return `Scheduled for ${accounts(n)}`;
    case "publishing":
      return `Publishing to ${accounts(n)}`;
    case "draft":
      return "Draft, not scheduled yet";
    case "failed":
      return post.note ? `Failed: ${post.note}` : "Failed";
    case "partial": {
      const failed = post.failedOn ?? [];
      return `Published on ${n - failed.length} of ${n} accounts, failed on ${joinList(failed.map(nameOf))}`;
    }
  }
}

/** How one account fared, for the popover's account list. Plans have nothing to show yet. */
export function accountStatus(post: Post, status: Status, platform: Platform): Status | null {
  switch (status) {
    case "published":
    case "failed":
    case "publishing":
      return status;
    case "partial":
      return post.failedOn?.includes(platform) ? "failed" : "published";
    default:
      return null;
  }
}

/** The chip's screen-reader description: when, what, where, how it went, and how to move it. */
export function describePost(
  post: Post,
  status: Status,
  nameOf: (platform: Platform) => string,
  movable: boolean,
): string {
  const where = joinList(post.platforms.map(nameOf));
  const text = `${dayLabel(post.day)} at ${post.time}. ${post.format} on ${where}. ${statusLine(post, status, nameOf)}.`;
  return movable ? `${text} Press Enter to move it.` : text;
}

const LEGEND_ORDER: readonly Status[] = ["published", "publishing", "scheduled", "draft", "partial", "failed"];

/** Counts for the legend, in a fixed order, leaving out statuses nothing has. */
export function statusCounts(statuses: readonly Status[]): [Status, number][] {
  return LEGEND_ORDER.map((status): [Status, number] => [
    status,
    statuses.filter((value) => value === status).length,
  ]).filter(([, count]) => count > 0);
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Where a chip's details popover goes, in the calendar's own coordinates: centred on the chip but
 * kept inside the calendar with a margin, below chips in the top half and above the rest.
 * `caret` is the arrow's distance from the popover's left edge.
 */
export function placePopover(
  root: Box,
  anchor: Box,
  preferredWidth = 252,
  margin = 8,
): { left: number; top: number; width: number; place: "above" | "below"; caret: number } {
  const width = Math.max(0, Math.min(preferredWidth, root.width - margin * 2));
  const center = anchor.left + anchor.width / 2 - root.left;
  const left = clamp(center - width / 2, margin, root.width - width - margin);
  const middle = anchor.top + anchor.height / 2 - root.top;
  const place = middle < root.height / 2 ? "below" : "above";
  const top = place === "below" ? anchor.top + anchor.height - root.top + 10 : anchor.top - root.top - 10;
  const caret = clamp(center - left, 16, width - 16);
  return { left, top, width, place, caret };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
