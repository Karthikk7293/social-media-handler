import type { Platform } from "./platforms";

/*
 * The publish demo's state and copy, kept free of React and the DOM so node:test can run it
 * (tests/demo-publish.test.ts). Only a type comes from ./platforms, so this file imports nothing
 * at runtime.
 */

export type Status = "ready" | "queued" | "publishing" | "published" | "failed";
export type Result = "published" | "failed";

/** The sample post. Fixed text, one emoji. */
export const POST_TEXT =
  "A root-bound snake plant gets a new home in under a minute. Loosen the roots, go up one pot size, water once. 🌱";
/** Split by code point, so typing never cuts the emoji in half. */
export const POST_CHARS: readonly string[] = Array.from(POST_TEXT);

/** Per-platform copy: the format each account gets, its caption limit and what it reports back. */
export const COPY: Record<Platform, { name: string; format: string; limit: number; result: string; toast: string }> = {
  instagram: {
    name: "Instagram",
    format: "Reel",
    limit: 2200,
    result: "Published as a Reel",
    toast: "Published to Instagram as a Reel",
  },
  facebook: {
    name: "Facebook",
    format: "Post",
    limit: 63206,
    result: "Published on the Page",
    toast: "Published on the Facebook Page",
  },
  youtube: {
    name: "YouTube",
    format: "Short",
    limit: 5000,
    result: "Short is live",
    toast: "YouTube Short is live",
  },
  x: { name: "X", format: "Post", limit: 280, result: "Published", toast: "Published to X" },
};
export const X_FAILED = "X didn’t accept the post. Retry from the post.";

/** X turns the first attempt of every run down, so the demo always shows one account failing on its own. */
export function outcome(platform: Platform, attempt: number): Result {
  return platform === "x" && attempt <= 1 ? "failed" : "published";
}

/* Timing, in milliseconds. The CSS draws each connector in 450ms and sends the pulse 150ms later
   for 650ms, so the pulse reaches a node ARRIVE ms after that node's stagger delay. */
export const STAGGER = 150;
export const ARRIVE = 800;
export const WORK: Record<Platform, number> = { instagram: 1300, facebook: 900, youtube: 1600, x: 1100 };
export const RETRY_WORK = 1300;
export const TYPE_MS = 1500;

/** When each character appears, from the start of typing: a short pause after "." and ",". */
export function typingTimes(chars: readonly string[], total: number): number[] {
  const weights = chars.map((_, index) => (index > 0 && /[.,]/.test(chars[index - 1]) ? 5 : 1));
  const sum = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  return weights.map((weight) => {
    acc += weight;
    return Math.round((acc / sum) * total);
  });
}
export const TYPE_TIMES: readonly number[] = typingTimes(POST_CHARS, TYPE_MS);

/** How many characters are typed `elapsed` ms after typing started. */
export function typedCount(elapsed: number, times: readonly number[] = TYPE_TIMES): number {
  let count = 0;
  while (count < times.length && times[count] <= elapsed) count++;
  return count;
}

export interface PlannedStatus {
  at: number;
  platform: Platform;
  status: Status;
}

/** A run's status changes in time order: each target starts publishing when its pulse arrives. */
export function planRun(targets: readonly Platform[]): PlannedStatus[] {
  return targets
    .flatMap((platform, index): PlannedStatus[] => {
      const start = index * STAGGER + ARRIVE;
      return [
        { at: start, platform, status: "publishing" },
        { at: start + WORK[platform], platform, status: outcome(platform, 1) },
      ];
    })
    .sort((a, b) => a.at - b.at);
}

/** "Instagram", "Instagram and X", "Instagram, Facebook and X". */
export function joinNames(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function nodeLabel(platform: Platform, status: Status): string {
  if (status === "published") return COPY[platform].result;
  if (status === "failed") return "Failed";
  if (status === "publishing") return "Publishing";
  if (status === "queued") return "Queued";
  return "Ready";
}

export function toastText(platform: Platform, result: Result): string {
  return result === "failed" ? X_FAILED : COPY[platform].toast;
}

function sentence(text: string): string {
  return text.endsWith(".") ? text : `${text}.`;
}

/* ---------- State ---------- */

export const MAX_TOASTS = 3;
const MAX_NOTES = 4;

export interface Toast {
  id: number;
  platform: Platform;
  status: Result;
  leaving: boolean;
}
export interface Note {
  id: number;
  text: string;
}
export interface PublishState {
  /** Key order is the platform order the state was made with. */
  selected: Record<Platform, boolean>;
  statuses: Record<Platform, Status>;
  /** Attempts in the current run: 1 after Publish, 2 after a retry. */
  attempts: Record<Platform, number>;
  /** When each connector's animation starts in the current attempt. */
  delays: Record<Platform, number>;
  run: { id: number; targets: readonly Platform[]; auto: boolean } | null;
  retry: { id: number; platform: Platform } | null;
  runs: number;
  /** One counter for run, retry, toast and note ids. */
  seq: number;
  /** Oldest first. */
  toasts: readonly Toast[];
  /** What the live region says, oldest first. */
  notes: readonly Note[];
}

export type PublishAction =
  | { type: "toggle"; platform: Platform }
  | { type: "publish"; auto?: boolean }
  | { type: "status"; runId: number; platform: Platform; status: Status }
  | { type: "retry"; platform: Platform }
  | { type: "retried"; retryId: number }
  | { type: "toast-leave"; id: number }
  | { type: "toast-remove"; id: number };

function each<T>(keys: readonly Platform[], value: (platform: Platform) => T): Record<Platform, T> {
  return Object.fromEntries(keys.map((platform) => [platform, value(platform)])) as Record<Platform, T>;
}

export function initialState(order: readonly Platform[]): PublishState {
  return {
    selected: each(order, () => true),
    statuses: each(order, () => "ready"),
    attempts: each(order, () => 0),
    delays: each(order, () => 0),
    run: null,
    retry: null,
    runs: 0,
    seq: 0,
    toasts: [],
    notes: [],
  };
}

function platformsOf(state: PublishState): Platform[] {
  return Object.keys(state.selected) as Platform[];
}

/** The selected accounts, in platform order. */
export function selectedPlatforms(state: PublishState): Platform[] {
  return platformsOf(state).filter((platform) => state.selected[platform]);
}

/** True while any account is queued or publishing. */
export function isBusy(state: PublishState): boolean {
  return platformsOf(state).some((platform) => {
    const status = state.statuses[platform];
    return status === "queued" || status === "publishing";
  });
}

function addNote(notes: readonly Note[], id: number, text: string): Note[] {
  return [...notes, { id, text }].slice(-MAX_NOTES);
}

/** Adds a toast; past MAX_TOASTS on screen, the oldest starts leaving. */
function addToast(toasts: readonly Toast[], toast: Toast): Toast[] {
  const next = [...toasts, toast];
  const showing = next.filter((item) => !item.leaving);
  const extra = new Set(showing.slice(0, Math.max(0, showing.length - MAX_TOASTS)).map((item) => item.id));
  return extra.size ? next.map((item) => (extra.has(item.id) ? { ...item, leaving: true } : item)) : next;
}

/** An account reports back: its status, a toast and a sentence for the live region. */
function settle(state: PublishState, platform: Platform, result: Result): PublishState {
  const toastId = state.seq + 1;
  const noteId = state.seq + 2;
  const text = toastText(platform, result);
  return {
    ...state,
    seq: noteId,
    statuses: { ...state.statuses, [platform]: result },
    toasts: addToast(state.toasts, { id: toastId, platform, status: result, leaving: false }),
    notes: addNote(state.notes, noteId, sentence(text)),
  };
}

export function publishReducer(state: PublishState, action: PublishAction): PublishState {
  switch (action.type) {
    case "toggle": {
      if (isBusy(state)) return state;
      const { platform } = action;
      return {
        ...state,
        selected: { ...state.selected, [platform]: !state.selected[platform] },
        statuses: { ...state.statuses, [platform]: "ready" },
      };
    }
    case "publish": {
      // The automatic press happens once, and never after the visitor has published.
      if (action.auto && state.runs > 0) return state;
      const targets = selectedPlatforms(state);
      if (targets.length === 0 || isBusy(state)) return state;
      const keys = platformsOf(state);
      const runId = state.seq + 1;
      const noteId = state.seq + 2;
      return {
        ...state,
        seq: noteId,
        runs: state.runs + 1,
        run: { id: runId, targets, auto: Boolean(action.auto) },
        retry: null,
        statuses: each(keys, (platform) => (targets.includes(platform) ? "queued" : "ready")),
        attempts: each(keys, (platform) => (targets.includes(platform) ? 1 : 0)),
        delays: each(keys, (platform) => Math.max(0, targets.indexOf(platform)) * STAGGER),
        notes: addNote(state.notes, noteId, `Publishing to ${joinNames(targets.map((p) => COPY[p].name))}.`),
      };
    }
    case "status": {
      const { platform, status } = action;
      if (!state.run || state.run.id !== action.runId) return state;
      const current = state.statuses[platform];
      if (current !== "queued" && current !== "publishing") return state;
      if (status === "published" || status === "failed") return settle(state, platform, status);
      return { ...state, statuses: { ...state.statuses, [platform]: status } };
    }
    case "retry": {
      const { platform } = action;
      if (state.statuses[platform] !== "failed") return state;
      const retryId = state.seq + 1;
      const noteId = state.seq + 2;
      return {
        ...state,
        seq: noteId,
        retry: { id: retryId, platform },
        statuses: { ...state.statuses, [platform]: "publishing" },
        attempts: { ...state.attempts, [platform]: state.attempts[platform] + 1 },
        delays: { ...state.delays, [platform]: 0 },
        notes: addNote(state.notes, noteId, `Publishing to ${COPY[platform].name} again.`),
      };
    }
    case "retried": {
      if (!state.retry || state.retry.id !== action.retryId) return state;
      const { platform } = state.retry;
      if (state.statuses[platform] !== "publishing") return { ...state, retry: null };
      return { ...settle(state, platform, outcome(platform, state.attempts[platform])), retry: null };
    }
    case "toast-leave": {
      if (!state.toasts.some((toast) => toast.id === action.id && !toast.leaving)) return state;
      return {
        ...state,
        toasts: state.toasts.map((toast) => (toast.id === action.id ? { ...toast, leaving: true } : toast)),
      };
    }
    case "toast-remove": {
      if (!state.toasts.some((toast) => toast.id === action.id)) return state;
      return { ...state, toasts: state.toasts.filter((toast) => toast.id !== action.id) };
    }
  }
}

/** The line beside the Publish button. */
export function footerLine(state: PublishState): string {
  const targets = selectedPlatforms(state);
  if (targets.length === 0) return "Pick at least one account";
  const total = targets.length;
  const count = (status: Status) => targets.filter((platform) => state.statuses[platform] === status).length;
  const published = count("published");
  const failed = count("failed");
  if (isBusy(state)) return `${published + failed} of ${total} done`;
  if (published + failed === 0) return `Goes to ${total} ${total === 1 ? "account" : "accounts"}`;
  return failed ? `${published} of ${total} published · ${failed} failed` : `${published} of ${total} published`;
}

export function buttonLabel(state: PublishState): string {
  if (isBusy(state)) return "Publishing…";
  return state.runs > 0 ? "Publish again" : "Publish";
}

/* ---------- Connectors ---------- */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Point {
  x: number;
  y: number;
}
export interface Wire {
  platform: Platform;
  d: string;
  end: Point;
}
export interface WireLayout {
  mode: "wide" | "stacked";
  hub: Point;
  wires: Wire[];
  /** Equal keys mean the same drawing. */
  key: string;
}

/** How far in from the composer's left edge the stacked layout's trunk runs. */
export const TRUNK_INSET = 22;

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * Connectors from the composer to each destination node, in the stage's pixel space. Wide: nodes sit
 * to the right and S-curves leave the composer's right edge. Stacked: nodes sit below, indented, and
 * a trunk runs down from the composer's bottom edge with a rounded branch into each node.
 */
export function layoutWires(composer: Box, nodes: readonly { platform: Platform; box: Box }[]): WireLayout {
  const wide = nodes.length > 0 && nodes.every(({ box }) => box.x >= composer.x + composer.w - 1);
  const hub: Point = wide
    ? { x: round(composer.x + composer.w), y: round(composer.y + composer.h / 2) }
    : { x: round(composer.x + TRUNK_INSET), y: round(composer.y + composer.h) };
  const wires = nodes.map(({ platform, box }) => {
    const end = { x: round(box.x), y: round(box.y + box.h / 2) };
    let d: string;
    if (wide) {
      const bend = round((end.x - hub.x) * 0.55);
      d = `M${hub.x} ${hub.y}C${round(hub.x + bend)} ${hub.y} ${round(end.x - bend)} ${end.y} ${end.x} ${end.y}`;
    } else {
      const radius = round(Math.max(0, Math.min(14, end.y - hub.y, end.x - hub.x)));
      d = `M${hub.x} ${hub.y}V${round(end.y - radius)}Q${hub.x} ${end.y} ${round(hub.x + radius)} ${end.y}H${end.x}`;
    }
    return { platform, d, end };
  });
  const mode = wide ? "wide" : "stacked";
  return { mode, hub, wires, key: `${mode}|${hub.x},${hub.y}|${wires.map((w) => w.d).join("|")}` };
}
