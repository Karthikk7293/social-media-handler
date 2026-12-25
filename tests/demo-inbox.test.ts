import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DELAYS,
  EARLIER,
  END,
  SCENARIOS,
  TYPE_TICKS,
  TYPE_TICK_MS,
  arrivalLabel,
  earlierFor,
  phaseState,
  replyAsLabel,
  sentLabel,
  stageOf,
  timeUntil,
  typedText,
} from "../components/demo/inbox-scenarios.ts";
import type { Platform } from "../components/demo/platforms.tsx";

const ORDER: Platform[] = ["instagram", "facebook", "youtube", "x"];
const emoji = (text: string) => (text.match(/\p{Extended_Pictographic}/gu) ?? []).length;

test("every platform has a scenario, written calmly with at most one emoji", () => {
  assert.deepEqual(Object.keys(SCENARIOS).sort(), [...ORDER].sort());
  for (const platform of ORDER) {
    const scenario = SCENARIOS[platform];
    assert.equal(scenario.platform, platform);
    assert.ok(emoji(scenario.message) + emoji(scenario.reply) <= 1, platform);
    for (const text of [scenario.message, scenario.reply, scenario.kind, scenario.delivered]) {
      assert.ok(!text.includes("!"), `${platform}: ${text}`);
    }
    assert.ok(scenario.name.startsWith(scenario.firstName), platform);
    const initials = scenario.name
      .split(" ")
      .map((part) => part[0])
      .join("");
    assert.equal(scenario.initials, initials, platform);
    assert.ok(scenario.reply.length <= 100, `${platform} reply fits the reply box`);
  }
});

test("the inbox always shows one older conversation from each other platform", () => {
  assert.equal(new Set(EARLIER.map((item) => item.id)).size, EARLIER.length);
  for (const platform of ORDER) {
    const earlier = earlierFor(platform);
    assert.equal(earlier.length, 3, platform);
    assert.ok(
      earlier.every((item) => item.platform !== platform),
      platform,
    );
    assert.equal(new Set(earlier.map((item) => item.platform)).size, 3, platform);
    assert.ok(
      earlier.every((item) => item.name !== SCENARIOS[platform].name),
      platform,
    );
  }
});

test("the timeline lasts 8 to 10 seconds and leaves room for each movement", () => {
  const total = timeUntil(END);
  assert.ok(total >= 8000 && total <= 10000, `total ${total}`);
  assert.equal(END, 8);
  assert.equal(timeUntil(0), 0);
  assert.equal(timeUntil(4), DELAYS[0] + DELAYS[1] + DELAYS[2] + DELAYS[3]);
  assert.ok(DELAYS[3] >= 700, "the packet reaches the inbox before the conversation lands");
  assert.ok(DELAYS[7] >= 700, "the packet reaches the platform before it shows Seen");
  assert.ok(TYPE_TICKS * TYPE_TICK_MS + 300 <= DELAYS[6], "the reply finishes typing before Send");
});

test("each step shows what the story says", () => {
  const idle = stageOf(0);
  assert.ok(
    Object.values(idle).every((value) => value === false),
    "nothing before the run",
  );
  assert.ok(stageOf(1).typing && !stageOf(1).message);
  assert.ok(stageOf(3).packetIn && !stageOf(3).arrived);
  assert.ok(stageOf(4).arrived && stageOf(4).toast && !stageOf(4).opened);
  assert.ok(stageOf(6).composing && !stageOf(6).sent);
  assert.ok(stageOf(7).sent && stageOf(7).packetOut && !stageOf(7).seen);
  const last = stageOf(END);
  assert.ok(last.message && last.arrived && last.opened && last.sent && last.seen, "final state shows everything");
  assert.ok(
    !last.typing && !last.packetIn && !last.packetOut && !last.toast && !last.composing,
    "nothing transient at the end",
  );
});

test("phases move from todo to active to done", () => {
  const phases = (step: number) => [0, 1, 2].map((phase) => phaseState(step, phase));
  assert.deepEqual(phases(0), ["todo", "todo", "todo"]);
  assert.deepEqual(phases(2), ["active", "todo", "todo"]);
  assert.deepEqual(phases(4), ["done", "active", "todo"]);
  assert.deepEqual(phases(6), ["done", "done", "active"]);
  assert.deepEqual(phases(END), ["done", "done", "done"]);
});

test("the reply types out in order and never splits an emoji", () => {
  const text = SCENARIOS.instagram.message;
  assert.equal(typedText(text, 0), "");
  assert.equal(typedText(text, TYPE_TICKS), text);
  assert.equal(typedText(text, TYPE_TICKS + 10), text);
  let previous = "";
  for (let tick = 0; tick <= TYPE_TICKS; tick += 1) {
    const typed = typedText(text, tick);
    assert.ok(typed.startsWith(previous), `tick ${tick}`);
    assert.ok(!/[\uD800-\uDBFF]$/.test(typed), `tick ${tick} ends mid-emoji`);
    previous = typed;
  }
});

test("labels name the platform and the account the reply goes out from", () => {
  assert.equal(replyAsLabel("@lumenandleaf", "Instagram"), "Reply as @lumenandleaf on Instagram");
  assert.equal(replyAsLabel("Lumen & Leaf", "Facebook"), "Reply as Lumen & Leaf on Facebook");
  assert.equal(arrivalLabel(SCENARIOS.instagram, "Instagram"), "New Instagram message from Maya");
  assert.equal(arrivalLabel(SCENARIOS.youtube, "YouTube"), "New YouTube comment from Sam");
  assert.equal(sentLabel("@lumenandleaf", "Instagram"), "Reply sent from @lumenandleaf on Instagram");
});
