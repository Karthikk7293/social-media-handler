import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DAY_COUNT,
  LIVE_POST_ID,
  LIVE_STEP,
  RANGE_LABEL,
  SAMPLE_POSTS,
  TIMELINE_DELAYS,
  TODAY,
  accountStatus,
  canMove,
  dayLabel,
  dayLongLabel,
  describePost,
  displayStatus,
  dropOutcome,
  isPast,
  joinList,
  moveMessage,
  movePost,
  newDraft,
  placePopover,
  postsByDay,
  staggerOrder,
  statusCounts,
  statusLine,
  stepTarget,
  type Post,
  type Status,
} from "../components/demo/calendar-logic.ts";
import type { Platform } from "../components/demo/platforms.tsx";

const NAMES: Record<Platform, string> = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", x: "X" };
const nameOf = (platform: Platform) => NAMES[platform];
const post = (id: string): Post => {
  const found = SAMPLE_POSTS.find((item) => item.id === id);
  assert.ok(found, id);
  return found;
};

test("the calendar covers three weeks from Monday, Mar 2 with today on Wednesday, Mar 11", () => {
  assert.equal(DAY_COUNT, 21);
  assert.equal(RANGE_LABEL, "Mar 2 – Mar 22");
  assert.equal(dayLabel(0), "Mon, Mar 2");
  assert.equal(dayLabel(TODAY), "Wed, Mar 11");
  assert.equal(dayLabel(10), "Thu, Mar 12");
  assert.equal(dayLabel(20), "Sun, Mar 22");
  assert.equal(dayLongLabel(TODAY), "Wednesday, March 11");
  assert.equal(isPast(TODAY - 1), true);
  assert.equal(isPast(TODAY), false);
});

test("the sample shows the past as it went out and the future as a plan", () => {
  const ids = new Set(SAMPLE_POSTS.map((item) => item.id));
  assert.equal(ids.size, SAMPLE_POSTS.length, "ids are unique");
  assert.ok(SAMPLE_POSTS.length >= 11 && SAMPLE_POSTS.length <= 14, "about a dozen posts");
  for (const item of SAMPLE_POSTS) {
    assert.ok(item.day >= 0 && item.day < DAY_COUNT, item.id);
    assert.match(item.time, /^\d\d:\d\d$/, item.id);
    if (item.day < TODAY) assert.ok(["published", "failed", "partial"].includes(item.status), item.id);
    else assert.ok(["scheduled", "draft"].includes(item.status), item.id);
    if (item.status === "failed" || item.status === "partial") assert.ok(item.failedOn?.length, item.id);
  }
  const count = (status: Status) => SAMPLE_POSTS.filter((item) => item.status === status).length;
  assert.equal(count("failed"), 1);
  assert.equal(count("partial"), 1);
  assert.ok(count("draft") >= 2);
  assert.deepEqual(new Set(SAMPLE_POSTS.map((item) => item.format)), new Set(["Post", "Reel", "Story", "Short"]));
  assert.deepEqual(
    new Set(SAMPLE_POSTS.flatMap((item) => item.platforms)),
    new Set(["instagram", "facebook", "youtube", "x"]),
  );
  const emoji = SAMPLE_POSTS.map((item) => item.title.match(/\p{Extended_Pictographic}/gu)?.length ?? 0);
  assert.ok(emoji.reduce((a, b) => a + b, 0) <= 1, "at most one emoji across the titles");
  for (const item of SAMPLE_POSTS) assert.doesNotMatch(item.title, /!/, item.id);
});

test("today's live post goes out to three accounts on the entrance timeline", () => {
  const live = post(LIVE_POST_ID);
  assert.equal(live.day, TODAY);
  assert.equal(live.status, "scheduled");
  assert.equal(live.platforms.length, 3);
  assert.equal(TIMELINE_DELAYS.length, LIVE_STEP.published);
  assert.equal(displayStatus(live, 0), "scheduled");
  assert.equal(displayStatus(live, LIVE_STEP.entered), "scheduled");
  assert.equal(displayStatus(live, LIVE_STEP.publishing), "publishing");
  assert.equal(displayStatus(live, LIVE_STEP.published), "published");
  assert.equal(displayStatus({ ...live, day: TODAY + 1 }, LIVE_STEP.published), "scheduled", "moved away first");
  assert.equal(displayStatus(post("workshop-countdown"), LIVE_STEP.published), "scheduled");
});

test("only scheduled posts and drafts move, and only to today or later", () => {
  assert.equal(canMove("scheduled"), true);
  assert.equal(canMove("draft"), true);
  const fixed: Status[] = ["published", "failed", "partial", "publishing"];
  for (const status of fixed) assert.equal(canMove(status), false);

  const workshop = post("workshop-countdown");
  assert.equal(dropOutcome(workshop, "scheduled", 10), "moved");
  assert.equal(dropOutcome(workshop, "scheduled", TODAY), "same");
  assert.equal(dropOutcome(workshop, "scheduled", TODAY - 1), "past");
  assert.equal(dropOutcome(workshop, "scheduled", null), "outside");
  assert.equal(dropOutcome(workshop, "publishing", 10), "locked");
  assert.equal(dropOutcome(post("monstera"), "published", 12), "locked");
  assert.equal(moveMessage(workshop, 10), "Moved ‘Workshop countdown’ to Thu, Mar 12");
});

test("arrow keys step a day or a week and stop at today and the last day", () => {
  assert.deepEqual(stepTarget(TODAY, "ArrowRight"), { day: TODAY + 1, blocked: null });
  assert.deepEqual(stepTarget(TODAY + 1, "ArrowLeft"), { day: TODAY, blocked: null });
  assert.deepEqual(stepTarget(TODAY, "ArrowLeft"), { day: TODAY, blocked: "past" });
  assert.deepEqual(stepTarget(TODAY + 3, "ArrowUp"), { day: TODAY + 3, blocked: "past" });
  assert.deepEqual(stepTarget(TODAY + 7, "ArrowUp"), { day: TODAY, blocked: null });
  assert.deepEqual(stepTarget(10, "ArrowDown"), { day: 17, blocked: null });
  assert.deepEqual(stepTarget(15, "ArrowDown"), { day: 15, blocked: "end" });
  assert.deepEqual(stepTarget(20, "ArrowRight"), { day: 20, blocked: "end" });
  assert.equal(stepTarget(12, "Enter"), null);
  assert.equal(stepTarget(12, "constructor"), null);
});

test("moving a post returns a new list and leaves the sample alone", () => {
  const moved = movePost(SAMPLE_POSTS, "workshop-countdown", 10);
  assert.notEqual(moved, SAMPLE_POSTS);
  assert.equal(moved.find((item) => item.id === "workshop-countdown")?.day, 10);
  assert.equal(post("workshop-countdown").day, TODAY);
  const days = postsByDay(moved);
  assert.equal(days.length, DAY_COUNT);
  assert.deepEqual(
    days[10].map((item) => item.id),
    ["workshop-countdown"],
  );
  assert.deepEqual(
    days[TODAY].map((item) => item.id),
    [LIVE_POST_ID],
  );
});

test("days list their posts by time and the stagger follows reading order", () => {
  const days = postsByDay([...SAMPLE_POSTS, newDraft(TODAY, 1), { ...newDraft(TODAY, 2), time: "08:00" }]);
  assert.deepEqual(
    days[TODAY].map((item) => item.time),
    ["08:00", "12:00", "12:00", "17:30"],
  );
  const order = staggerOrder(postsByDay(SAMPLE_POSTS));
  assert.equal(order.size, SAMPLE_POSTS.length);
  assert.equal(order.get("monstera"), 0);
  const live = order.get(LIVE_POST_ID);
  const later = order.get("workshop-countdown");
  assert.ok(live !== undefined && later !== undefined && live < later);
});

test("new drafts are blank plans", () => {
  const draft = newDraft(12, 2);
  assert.equal(draft.id, "new-draft-2");
  assert.equal(draft.title, "New draft");
  assert.equal(draft.status, "draft");
  assert.equal(draft.day, 12);
});

test("status lines and descriptions say what happened in words", () => {
  assert.equal(joinList(["Instagram"]), "Instagram");
  assert.equal(joinList(["Instagram", "X"]), "Instagram and X");
  assert.equal(joinList(["Instagram", "Facebook", "X"]), "Instagram, Facebook and X");
  const clinic = post("plant-clinic");
  assert.equal(statusLine(clinic, "partial", nameOf), "Published on 2 of 3 accounts, failed on X");
  assert.equal(statusLine(post("spring-sale"), "failed", nameOf), "Failed: X needs reconnecting");
  assert.equal(statusLine(post(LIVE_POST_ID), "published", nameOf), "Published on 3 accounts");
  assert.equal(statusLine(post("repotting"), "published", nameOf), "Published on 1 account");
  assert.equal(accountStatus(clinic, "partial", "x"), "failed");
  assert.equal(accountStatus(clinic, "partial", "instagram"), "published");
  assert.equal(accountStatus(post("workshop-countdown"), "scheduled", "instagram"), null);
  assert.equal(
    describePost(post("workshop-countdown"), "scheduled", nameOf, true),
    "Wed, Mar 11 at 17:30. Reel on Instagram and Facebook. Scheduled for 2 accounts. Press Enter to move it.",
  );
  assert.doesNotMatch(describePost(post("monstera"), "published", nameOf, false), /Enter/);
});

test("the legend counts statuses in a fixed order and skips empty ones", () => {
  assert.deepEqual(statusCounts(["draft", "published", "failed", "published"]), [
    ["published", 2],
    ["draft", 1],
    ["failed", 1],
  ]);
});

test("the popover stays inside the calendar on the edge columns", () => {
  const root = { left: 100, top: 50, width: 700, height: 560 };
  const left = placePopover(root, { left: 104, top: 120, width: 90, height: 60 });
  assert.equal(left.left, 8);
  assert.equal(left.place, "below");
  assert.equal(left.top, 120 + 60 - 50 + 10);
  assert.ok(left.caret >= 16 && left.caret <= left.width - 16);

  const right = placePopover(root, { left: 700, top: 480, width: 90, height: 60 });
  assert.equal(right.left + right.width, 700 - 8);
  assert.equal(right.place, "above");
  assert.equal(right.top, 480 - 50 - 10);

  const narrow = placePopover({ left: 0, top: 0, width: 200, height: 400 }, { left: 20, top: 10, width: 80, height: 50 });
  assert.equal(narrow.width, 184);
  assert.equal(narrow.left, 8);
});
