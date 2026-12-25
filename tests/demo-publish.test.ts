import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ARRIVE,
  COPY,
  MAX_TOASTS,
  POST_CHARS,
  STAGGER,
  TYPE_MS,
  TYPE_TIMES,
  WORK,
  X_FAILED,
  buttonLabel,
  footerLine,
  initialState,
  isBusy,
  joinNames,
  layoutWires,
  nodeLabel,
  outcome,
  planRun,
  publishReducer,
  selectedPlatforms,
  typedCount,
  type PublishAction,
  type PublishState,
} from "../components/demo/publish-logic.ts";
import type { Platform } from "../components/demo/platforms.tsx";

const ORDER: Platform[] = ["instagram", "facebook", "youtube", "x"];
const run = (state: PublishState, ...actions: PublishAction[]) => actions.reduce(publishReducer, state);
/** The current run, which the test expects to exist. */
const runOf = (state: PublishState) => {
  assert.ok(state.run, "a run is going");
  return state.run;
};
/** Plays a run's planned status changes. */
const finish = (state: PublishState) => {
  const current = runOf(state);
  return planRun(current.targets).reduce(
    (next, step) => publishReducer(next, { type: "status", runId: current.id, platform: step.platform, status: step.status }),
    state,
  );
};
const lastNote = (state: PublishState) => state.notes.at(-1)?.text;

test("the sample post fits every platform and has at most one emoji", () => {
  const emoji = POST_CHARS.filter((char) => /\p{Extended_Pictographic}/u.test(char));
  assert.ok(emoji.length <= 1);
  for (const platform of ORDER) assert.ok(POST_CHARS.length <= COPY[platform].limit, platform);
  assert.deepEqual(
    ORDER.map((platform) => COPY[platform].format),
    ["Reel", "Post", "Short", "Post"],
  );
});

test("typing takes about a second and a half and never goes backwards", () => {
  assert.equal(TYPE_TIMES.length, POST_CHARS.length);
  assert.equal(TYPE_TIMES.at(-1), TYPE_MS);
  for (let i = 1; i < TYPE_TIMES.length; i++) assert.ok(TYPE_TIMES[i] >= TYPE_TIMES[i - 1]);
  assert.equal(typedCount(0), 0);
  assert.equal(typedCount(TYPE_MS), POST_CHARS.length);
  assert.equal(typedCount(TYPE_MS * 10), POST_CHARS.length);
  const half = typedCount(TYPE_MS / 2);
  assert.ok(half > 0 && half < POST_CHARS.length);
});

test("a run fans out in order and X fails only on its first attempt", () => {
  const plan = planRun(ORDER);
  assert.equal(plan.length, 8);
  for (let i = 1; i < plan.length; i++) assert.ok(plan[i].at >= plan[i - 1].at, "time order");
  ORDER.forEach((platform, index) => {
    const steps = plan.filter((step) => step.platform === platform);
    assert.deepEqual(steps[0], { at: index * STAGGER + ARRIVE, platform, status: "publishing" });
    assert.equal(steps[1].at, index * STAGGER + ARRIVE + WORK[platform]);
  });
  assert.equal(outcome("x", 1), "failed");
  assert.equal(outcome("x", 2), "published");
  assert.equal(outcome("instagram", 1), "published");
});

test("publishing queues every selected account, then each reports back with a toast", () => {
  let state = initialState(ORDER);
  assert.equal(footerLine(state), "Goes to 4 accounts");
  assert.equal(buttonLabel(state), "Publish");
  state = run(state, { type: "publish", auto: true });
  const queued = state;
  assert.equal(queued.runs, 1);
  assert.deepEqual(runOf(queued).targets, ORDER);
  assert.ok(ORDER.every((platform) => queued.statuses[platform] === "queued"));
  assert.deepEqual(
    ORDER.map((platform) => queued.delays[platform]),
    [0, STAGGER, 2 * STAGGER, 3 * STAGGER],
  );
  assert.ok(isBusy(queued));
  assert.equal(buttonLabel(queued), "Publishing…");
  assert.equal(lastNote(queued), "Publishing to Instagram, Facebook, YouTube and X.");

  // Toggles and a second Publish wait while the run is going.
  assert.equal(publishReducer(queued, { type: "toggle", platform: "x" }), queued);
  assert.equal(publishReducer(queued, { type: "publish" }), queued);

  const done = finish(queued);
  assert.equal(isBusy(done), false);
  assert.deepEqual(
    ORDER.map((platform) => nodeLabel(platform, done.statuses[platform])),
    ["Published as a Reel", "Published on the Page", "Short is live", "Failed"],
  );
  assert.equal(footerLine(done), "3 of 4 published · 1 failed");
  assert.equal(buttonLabel(done), "Publish again");

  // Four results: only three toasts stay on screen, the oldest is leaving.
  assert.equal(done.toasts.length, 4);
  assert.equal(done.toasts.filter((toast) => !toast.leaving).length, MAX_TOASTS);
  assert.equal(done.toasts[0].leaving, true);
  assert.ok(done.toasts.some((toast) => toast.platform === "x" && toast.status === "failed"));
  assert.ok(done.notes.some((note) => note.text === X_FAILED));
});

test("retry publishes X on its second attempt", () => {
  let state = finish(run(initialState(ORDER), { type: "publish" }));
  assert.equal(publishReducer(state, { type: "retry", platform: "instagram" }), state, "only a failure retries");
  state = run(state, { type: "retry", platform: "x" });
  assert.equal(state.statuses.x, "publishing");
  assert.equal(state.attempts.x, 2);
  assert.equal(state.delays.x, 0);
  assert.ok(isBusy(state));
  const retry = state.retry;
  assert.ok(retry, "a retry is going");
  assert.equal(publishReducer(state, { type: "retried", retryId: retry.id + 99 }), state, "stale timer");
  state = run(state, { type: "retried", retryId: retry.id });
  assert.equal(state.statuses.x, "published");
  assert.equal(state.retry, null);
  assert.equal(footerLine(state), "4 of 4 published");
  assert.equal(lastNote(state), "Published to X.");
});

test("an automatic press happens once and never after the visitor published", () => {
  const first = finish(run(initialState(ORDER), { type: "publish" }));
  assert.equal(publishReducer(first, { type: "publish", auto: true }), first);
  const again = run(first, { type: "publish" });
  assert.equal(again.runs, 2);
  assert.equal(again.attempts.x, 1, "every run starts at attempt one");
});

test("with no account selected nothing publishes", () => {
  let state = initialState(ORDER);
  for (const platform of ORDER) state = run(state, { type: "toggle", platform });
  assert.deepEqual(selectedPlatforms(state), []);
  assert.equal(footerLine(state), "Pick at least one account");
  assert.equal(publishReducer(state, { type: "publish" }), state);
  state = run(state, { type: "toggle", platform: "youtube" }, { type: "toggle", platform: "instagram" });
  assert.deepEqual(selectedPlatforms(state), ["instagram", "youtube"], "platform order, not click order");
  assert.equal(footerLine(state), "Goes to 2 accounts");
});

test("stale status events are ignored", () => {
  const state = run(initialState(ORDER), { type: "publish" });
  assert.equal(
    publishReducer(state, { type: "status", runId: runOf(state).id + 1, platform: "x", status: "failed" }),
    state,
  );
});

test("toasts leave and go", () => {
  let state = finish(run(initialState(["instagram"]), { type: "publish" }));
  const [toast] = state.toasts;
  state = run(state, { type: "toast-leave", id: toast.id });
  assert.equal(state.toasts[0].leaving, true);
  assert.equal(publishReducer(state, { type: "toast-leave", id: toast.id }), state);
  state = run(state, { type: "toast-remove", id: toast.id });
  assert.equal(state.toasts.length, 0);
});

test("names join in plain English", () => {
  assert.equal(joinNames([]), "");
  assert.equal(joinNames(["X"]), "X");
  assert.equal(joinNames(["Instagram", "X"]), "Instagram and X");
  assert.equal(joinNames(["Instagram", "Facebook", "X"]), "Instagram, Facebook and X");
});

test("connectors fan out sideways on wide frames and branch off a trunk when stacked", () => {
  const composer = { x: 18, y: 20, w: 320, h: 400 };
  const wide = layoutWires(composer, [
    { platform: "instagram", box: { x: 386, y: 60, w: 184, h: 70 } },
    { platform: "x", box: { x: 386, y: 300, w: 184, h: 70 } },
  ]);
  assert.equal(wide.mode, "wide");
  assert.deepEqual(wide.hub, { x: 338, y: 220 });
  assert.match(wide.wires[0].d, /^M338 220C/);
  assert.deepEqual(wide.wires[1].end, { x: 386, y: 335 });

  const stacked = layoutWires({ x: 14, y: 16, w: 272, h: 380 }, [
    { platform: "facebook", box: { x: 58, y: 422, w: 228, h: 70 } },
  ]);
  assert.equal(stacked.mode, "stacked");
  assert.deepEqual(stacked.hub, { x: 36, y: 396 });
  assert.equal(stacked.wires[0].d, "M36 396V443Q36 457 50 457H58");
  assert.notEqual(stacked.key, wide.key);
  assert.equal(layoutWires(composer, []).wires.length, 0);
});
