import type { Platform } from "./platforms";

/*
 * Sample data and timing for the Engage demo (inbox-demo.tsx): a message arrives on a platform,
 * lands in Social Media Handler's inbox and gets a reply from the same account. Everything here is
 * invented for the sample plant shop "Lumen & Leaf"; no real people or accounts.
 * Pure on purpose, so tests/demo-inbox.test.ts can load it without React.
 */

/** A dark, neutral avatar tint. Brand colours only ever come from PlatformIcon. */
export type Tint = "sky" | "sage" | "sand" | "plum" | "rose";

export interface Person {
  name: string;
  handle: string;
  initials: string;
  tint: Tint;
}

export interface Scenario extends Person {
  platform: Platform;
  firstName: string;
  /** What kind of message it is, as the inbox labels it. */
  kind: string;
  /** The word used in "New Instagram message from Maya". */
  noun: "message" | "comment" | "mention";
  /** Private messages read as a chat; public comments and mentions read as a thread. */
  layout: "chat" | "comments";
  /** What a comment sits on, when it sits on something. */
  context?: string;
  message: string;
  reply: string;
  /** Shown under the shop's reply on the platform side. */
  delivered: string;
}

export const SCENARIOS: Record<Platform, Scenario> = {
  instagram: {
    platform: "instagram",
    name: "Maya Reyes",
    firstName: "Maya",
    handle: "@maya.grows",
    initials: "MR",
    tint: "rose",
    kind: "Direct message",
    noun: "message",
    layout: "chat",
    message: "Hi, does the fiddle leaf fig come in a 25 cm pot? Mine has outgrown the old one 🌱",
    reply: "Hi Maya, it does. The 25 cm pot is back in stock and ships tomorrow. Shall I set one aside?",
    delivered: "Seen",
  },
  facebook: {
    platform: "facebook",
    name: "Chloe Martin",
    firstName: "Chloe",
    handle: "chloe.martin",
    initials: "CM",
    tint: "sky",
    kind: "Messenger",
    noun: "message",
    layout: "chat",
    message: "Hello, I ordered the calathea set yesterday. Could it go to my office address instead?",
    reply: "Of course, Chloe. Send the new address here and we'll change it before the order ships.",
    delivered: "Seen",
  },
  youtube: {
    platform: "youtube",
    name: "Sam Okafor",
    firstName: "Sam",
    handle: "@samsgreenroom",
    initials: "SO",
    tint: "sand",
    kind: "Comment on your Short",
    noun: "comment",
    layout: "comments",
    context: "Repotting a snake plant",
    message: "How long should I wait before watering after repotting?",
    reply: "Give it about a week so the roots can settle, then water lightly and let the soil dry out.",
    delivered: "Reply posted",
  },
  x: {
    platform: "x",
    name: "Riley Chen",
    firstName: "Riley",
    handle: "@rileyplants",
    initials: "RC",
    tint: "sage",
    kind: "Mention",
    noun: "mention",
    layout: "comments",
    message: "@lumenandleaf the monstera arrived this morning, packed perfectly. Thank you 🙌",
    reply: "So glad it got there safely, Riley. Send us a photo once it settles in, we'd love to see it.",
    delivered: "Reply posted",
  },
};

/** Older conversations already in the inbox, answered. One per platform, newest first. */
export interface Earlier extends Person {
  id: string;
  platform: Platform;
  kind: string;
  message: string;
  reply: string;
  time: string;
}

export const EARLIER: readonly Earlier[] = [
  {
    id: "earlier-instagram",
    platform: "instagram",
    name: "Ava Chen",
    handle: "@ava.and.ferns",
    initials: "AC",
    tint: "plum",
    kind: "Direct message",
    message: "Do you deliver on Sundays?",
    reply: "We do, between 10 and 2.",
    time: "2h",
  },
  {
    id: "earlier-facebook",
    platform: "facebook",
    name: "Priya Nair",
    handle: "priya.nair",
    initials: "PN",
    tint: "sand",
    kind: "Comment on your post",
    message: "Is the hanging planter still available?",
    reply: "It is, in sage and in sand.",
    time: "3h",
  },
  {
    id: "earlier-youtube",
    platform: "youtube",
    name: "Marco Silva",
    handle: "@marcosilva",
    initials: "MS",
    tint: "sky",
    kind: "Comment on your video",
    message: "Great tip about bottom watering.",
    reply: "Thanks Marco, glad it helped.",
    time: "Yesterday",
  },
  {
    id: "earlier-x",
    platform: "x",
    name: "Lena Fischer",
    handle: "@lenagrows",
    initials: "LF",
    tint: "sage",
    kind: "Mention",
    message: "@lumenandleaf any pet-safe plants for a dark hallway?",
    reply: "A cast iron plant or a parlour palm both cope well.",
    time: "Mon",
  },
];

/** The three older conversations shown under a new one: one from each of the other platforms. */
export function earlierFor(platform: Platform): Earlier[] {
  return EARLIER.filter((conversation) => conversation.platform !== platform);
}

/*
 * The timeline, in milliseconds before each step:
 * 1 typing on the platform · 2 the message · 3 it travels to the inbox · 4 it lands, with a toast ·
 * 5 the conversation opens · 6 the reply types · 7 it is sent and travels back · 8 seen on the platform.
 */
export const DELAYS = [500, 1200, 600, 800, 1200, 700, 2500, 900] as const;
export const END = DELAYS.length;

/** Milliseconds from the start of a run until `step`. */
export function timeUntil(step: number): number {
  return DELAYS.slice(0, step).reduce((total, ms) => total + ms, 0);
}

/** What is on screen at a step. */
export function stageOf(step: number) {
  return {
    typing: step === 1,
    message: step >= 2,
    packetIn: step === 3,
    arrived: step >= 4,
    toast: step === 4 || step === 5,
    opened: step >= 5,
    composing: step === 6,
    sent: step >= 7,
    packetOut: step === 7,
    seen: step >= 8,
  };
}

/** The three phases under the demo: arrives (steps 1–2), lands (3–5), answered (6–7). */
const PHASE_STEPS = [
  [1, 3],
  [3, 6],
  [6, 8],
] as const;

export type PhaseState = "todo" | "active" | "done";

export function phaseState(step: number, phase: number): PhaseState {
  const [from, to] = PHASE_STEPS[Math.min(Math.max(phase, 0), PHASE_STEPS.length - 1)];
  if (step >= to) return "done";
  return step >= from ? "active" : "todo";
}

/** The reply types out over TYPE_TICKS ticks of TYPE_TICK_MS, whatever its length. */
export const TYPE_TICK_MS = 40;
export const TYPE_TICKS = 45;

/** The part of `text` typed after `tick` ticks. Counts code points, so an emoji never splits. */
export function typedText(text: string, tick: number): string {
  const characters = Array.from(text);
  const done = Math.min(Math.max(tick, 0), TYPE_TICKS) / TYPE_TICKS;
  return characters.slice(0, Math.ceil(characters.length * done)).join("");
}

export function replyAsLabel(account: string, platformName: string): string {
  return `Reply as ${account} on ${platformName}`;
}

export function arrivalLabel(scenario: Scenario, platformName: string): string {
  return `New ${platformName} ${scenario.noun} from ${scenario.firstName}`;
}

export function sentLabel(account: string, platformName: string): string {
  return `Reply sent from ${account} on ${platformName}`;
}
