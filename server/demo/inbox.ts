/**
 * Demo inbox for "Lumen & Leaf", the fictional houseplant shop the demo
 * workspace manages, spread across its demo accounts (Instagram has two: the
 * shop and "Leaf Lab Workshops", its classes account). Shown for every
 * platform that isn't live yet. The same `now` always gives the same items;
 * times are relative to it (last 10 days). People and handles are made up.
 * Pure.
 */
import { DEMO_ACCOUNT_LIST, DEMO_ACCOUNTS, type DemoAccount } from "./workspace.ts";
import type { AccountId, InboxItem, InboxKind, Platform } from "../../lib/types.ts";

interface SeedReply {
  /** Minutes after the item was written. */
  after: number;
  fromUs: boolean;
  text: string;
}

interface Seed {
  key: string;
  platform: Platform;
  /** Demo account slug (the part after `${platform}:demo-`); the platform's main account when omitted. */
  account?: string;
  kind: InboxKind;
  author: string;
  handle: string | null;
  text: string;
  /** Minutes before now. */
  ago: number;
  context: string | null;
  read: boolean;
  replies?: SeedReply[];
}

const HOUR = 60;
const DAY = 24 * HOUR;

const POSTS = {
  monstera: "Monstera Monday: repotting a 6-year-old Monstera deliciosa",
  winterWater: "Our winter watering guide (swipe →)",
  pinkPrincess: "New in: Pink Princess Philodendron",
  lowLightIg: "5 plants for that dark corner",
  market: "Find us at the Riverside Saturday Market",
  selfWatering: "Self-watering pots are back in stock",
  workshop: "Beginner plant care workshop: sign-ups are open",
  shipping: "Holiday shipping update: what to expect",
  fiddleVideo: "Repotting a root-bound Fiddle Leaf Fig, step by step",
  pothosVideo: "How to propagate Pothos in water (and when to move it to soil)",
  lowLightVideo: "5 low-light plants that actually thrive in a north-facing flat",
  terrarium: "Terrarium building class: last few spots for Saturday",
  kokedama: "Kokedama workshop: thank you to everyone who came!",
};

const SEEDS: Seed[] = [
  /* ---------- Instagram comments ---------- */
  {
    key: "ig-c-1001",
    platform: "instagram",
    kind: "comment",
    author: "Maya",
    handle: "maya.grows",
    text: "Is this the same pot size you sell in the shop? I want one for my Monstera 😍",
    ago: 25,
    context: POSTS.monstera,
    read: false,
  },
  {
    key: "ig-c-1002",
    platform: "instagram",
    kind: "comment",
    author: "Theo",
    handle: "theo_in_the_jungle",
    text: "How often do you water a string of pearls in winter? Mine keep shrivelling no matter what I do.",
    ago: 3 * HOUR + 10,
    context: POSTS.winterWater,
    read: false,
  },
  {
    key: "ig-c-1003",
    platform: "instagram",
    kind: "comment",
    author: "Growth Boost Agency",
    handle: "growth.boost.247",
    text: "🔥 Love your feed!! Want 10K REAL followers in 7 days? DM us now for a FREE trial 🔥🔥🔥",
    ago: 5 * HOUR + 2,
    context: POSTS.monstera,
    read: false,
  },
  {
    key: "ig-c-1004",
    platform: "instagram",
    kind: "comment",
    author: "Priya",
    handle: "priya.plantmum",
    text: "Got my Pink Princess yesterday and it's even prettier in person. Packed so well too!",
    ago: 1 * DAY + 2 * HOUR,
    context: POSTS.pinkPrincess,
    read: true,
    replies: [
      {
        after: 48,
        fromUs: true,
        text: "Thank you, Priya! Give it bright, indirect light and it'll keep pushing out pink leaves 🌿",
      },
    ],
  },
  {
    key: "ig-c-1005",
    platform: "instagram",
    kind: "comment",
    author: "Jonas",
    handle: "jonas.leaf",
    text: "Do you ship to Ireland?",
    ago: 2 * DAY + 5 * HOUR,
    context: POSTS.pinkPrincess,
    read: true,
    replies: [{ after: 95, fromUs: true, text: "Not yet, Jonas, but EU shipping is coming in the spring. We'll shout about it here first!" }],
  },

  /* ---------- Instagram: Leaf Lab Workshops (second account) ---------- */
  {
    key: "ig-c-1101",
    platform: "instagram",
    account: "leaflab",
    kind: "comment",
    author: "Ana Beatriz",
    handle: "ana.beatriz.green",
    text: "Will there be another terrarium class in January? I'd love to book for two.",
    ago: 1 * HOUR + 35,
    context: POSTS.terrarium,
    read: false,
  },
  {
    key: "ig-m-1102",
    platform: "instagram",
    account: "leaflab",
    kind: "message",
    author: "Freya",
    handle: "freya.and.ferns",
    text: "Hiya! Do you run private workshops for hen parties? We'd be about 12 people.",
    ago: 11 * HOUR + 20,
    context: null,
    read: false,
  },
  {
    key: "ig-m-1103",
    platform: "instagram",
    account: "leaflab",
    kind: "message",
    author: "Omar",
    handle: "omar.potters",
    text: "Can I bring my own jar to the terrarium class, or is everything provided?",
    ago: 2 * DAY + 9 * HOUR,
    context: null,
    read: true,
    replies: [
      {
        after: 26,
        fromUs: true,
        text: "Everything's provided, Omar, but you're very welcome to bring your own jar if you have a favourite!",
      },
    ],
  },
  {
    key: "ig-c-1104",
    platform: "instagram",
    account: "leaflab",
    kind: "comment",
    author: "Clara",
    handle: "clara.slowmornings",
    text: "Best Saturday morning I've had in ages. My kokedama is already on the windowsill 💚",
    ago: 5 * DAY + 4 * HOUR,
    context: POSTS.kokedama,
    read: true,
  },

  /* ---------- Instagram direct messages ---------- */
  {
    key: "ig-m-2001",
    platform: "instagram",
    kind: "message",
    author: "Lucas Moreno",
    handle: "lucasmoreno",
    text: "Hi! I ordered a Calathea on Monday (order LL-20481) and the tracking hasn't moved in 3 days. Any news?",
    ago: 50,
    context: null,
    read: false,
  },
  {
    key: "ig-m-2002",
    platform: "instagram",
    kind: "message",
    author: "Sofie",
    handle: "sofiekb",
    text: "Do you do gift wrapping? It's for my sister's birthday on Friday 🎁",
    ago: 1 * DAY + 6 * HOUR,
    context: null,
    read: true,
    replies: [
      {
        after: 22,
        fromUs: true,
        text: "We do! Leave a note at checkout and we'll wrap it in kraft paper with a sprig of dried eucalyptus.",
      },
      { after: 31, fromUs: false, text: "Perfect, thank you!!" },
    ],
  },
  {
    key: "ig-m-2003",
    platform: "instagram",
    kind: "message",
    author: "Ravi",
    handle: "ravi.makes.things",
    text: "Hey! Would you be up for a collab? I make ceramic planters and I think our audiences overlap a lot.",
    ago: 2 * DAY + 3 * HOUR,
    context: null,
    read: false,
  },
  {
    key: "ig-m-2004",
    platform: "instagram",
    kind: "message",
    author: "Hannah",
    handle: "hannah_k",
    text: "My fiddle leaf fig has been dropping leaves since I moved it near the window 😭 what am I doing wrong?",
    ago: 4 * DAY + 2 * HOUR,
    context: null,
    read: true,
    replies: [
      {
        after: 40,
        fromUs: true,
        text: "Oh no! Fiddle leaf figs really dislike being moved. Give it 2–3 weeks to settle, keep it away from drafts, and only water when the top 5 cm of soil is dry.",
      },
    ],
  },

  /* ---------- Facebook comments ---------- */
  {
    key: "fb-c-3001",
    platform: "facebook",
    kind: "comment",
    author: "Margaret Ellis",
    handle: null,
    text: "Will you be at the Saturday market again this month?",
    ago: 2 * HOUR + 15,
    context: POSTS.market,
    read: false,
  },
  {
    key: "fb-c-3002",
    platform: "facebook",
    kind: "comment",
    author: "Greg Hollis",
    handle: null,
    text: "Ordered two weeks ago and still nothing. Not impressed.",
    ago: 7 * HOUR + 30,
    context: POSTS.shipping,
    read: false,
  },
  {
    key: "fb-c-3003",
    platform: "facebook",
    kind: "comment",
    author: "Dave Okafor",
    handle: null,
    text: "Bought the self-watering pot set last month. Honestly the best thing I've bought this year.",
    ago: 1 * DAY + 9 * HOUR,
    context: POSTS.selfWatering,
    read: true,
  },
  {
    key: "fb-c-3004",
    platform: "facebook",
    kind: "comment",
    author: "Linda Moreau",
    handle: null,
    text: "Is the workshop OK for complete beginners? I've killed every plant I've ever owned 😅",
    ago: 3 * DAY + 4 * HOUR,
    context: POSTS.workshop,
    read: true,
    replies: [
      {
        after: 65,
        fromUs: true,
        text: "Absolutely, Linda, it's made for beginners. You'll go home with a potted plant and a care cheat sheet.",
      },
    ],
  },

  /* ---------- Facebook Messenger ---------- */
  {
    key: "fb-m-4001",
    platform: "facebook",
    kind: "message",
    author: "Chloe Bennett",
    handle: null,
    text: "Hi, can I change the delivery address on my order? I just realised I put my old flat 🙈",
    ago: 15,
    context: null,
    read: false,
  },
  {
    key: "fb-m-4002",
    platform: "facebook",
    kind: "message",
    author: "Samir Haddad",
    handle: null,
    text: "Do you offer discounts for office orders? We're after about 20 plants for our new office.",
    ago: 6 * HOUR + 5,
    context: null,
    read: false,
  },
  {
    key: "fb-m-4003",
    platform: "facebook",
    kind: "message",
    author: "Emily Tran",
    handle: null,
    text: "Is the snake plant safe for cats?",
    ago: 2 * DAY + 8 * HOUR,
    context: null,
    read: true,
    replies: [
      {
        after: 18,
        fromUs: true,
        text: "Snake plants are mildly toxic to cats, so we'd keep it out of reach. Calatheas, Peperomias and Boston ferns are all pet-safe!",
      },
      { after: 27, fromUs: false, text: "Ooh, I'll go with a Calathea then. Thanks!" },
    ],
  },
  {
    key: "fb-m-4004",
    platform: "facebook",
    kind: "message",
    author: "Tom Fischer",
    handle: null,
    text: "My order arrived with a cracked pot. The plant's fine, but the pot is in two pieces.",
    ago: 5 * DAY + 1 * HOUR,
    context: null,
    read: true,
    replies: [
      { after: 35, fromUs: true, text: "So sorry about that, Tom! We've sent a replacement pot today. No need to return the broken one." },
    ],
  },

  /* ---------- YouTube comments ---------- */
  {
    key: "yt-c-5001",
    platform: "youtube",
    kind: "comment",
    author: "PlantDadMike",
    handle: "@plantdadmike",
    text: "That root-washing trick at 4:12 saved my fiddle leaf. Subscribed!",
    ago: 1 * HOUR + 5,
    context: POSTS.fiddleVideo,
    read: false,
  },
  {
    key: "yt-c-5002",
    platform: "youtube",
    kind: "comment",
    author: "Greenhouse Gabby",
    handle: "@greenhousegabby",
    text: "What soil mix are you using here? It looks super chunky.",
    ago: 9 * HOUR + 40,
    context: POSTS.fiddleVideo,
    read: false,
  },
  {
    key: "yt-c-5003",
    platform: "youtube",
    kind: "comment",
    author: "Kenji Watanabe",
    handle: "@kenjiw",
    text: "Could you do one on propagating ZZ plants? Mine are taking forever.",
    ago: 1 * DAY + 11 * HOUR,
    context: POSTS.pothosVideo,
    read: false,
  },
  {
    key: "yt-c-5004",
    platform: "youtube",
    kind: "comment",
    author: "Rosa Delgado",
    handle: "@rosadelgado",
    text: "Followed this and all 6 cuttings rooted in two weeks 🙌",
    ago: 3 * DAY + 6 * HOUR,
    context: POSTS.pothosVideo,
    read: true,
    replies: [{ after: 120, fromUs: true, text: "Amazing, Rosa! Pothos really are the plant that keeps on giving 🌱" }],
  },
  {
    key: "yt-c-5005",
    platform: "youtube",
    kind: "comment",
    author: "Nate B",
    handle: "@nateb",
    text: "Great tips, but the music is way louder than your voice in this one.",
    ago: 4 * DAY + 9 * HOUR,
    context: POSTS.lowLightVideo,
    read: true,
  },
  {
    key: "yt-c-5006",
    platform: "youtube",
    kind: "comment",
    author: "Ingrid Larsen",
    handle: "@ingridgrows",
    text: "Where did you get that macramé hanger? I love it.",
    ago: 8 * DAY + 3 * HOUR,
    context: POSTS.lowLightVideo,
    read: true,
  },

  /* ---------- X mentions ---------- */
  {
    key: "x-n-6001",
    platform: "x",
    kind: "mention",
    author: "Ollie Park",
    handle: "ollie_park",
    text: "@lumenandleaf just got my first ever plant delivery and the handwritten care card made my day 🌿",
    ago: 40,
    context: null,
    read: false,
  },
  {
    key: "x-n-6002",
    platform: "x",
    kind: "mention",
    author: "Bea Sutton",
    handle: "beasutton",
    text: "@lumenandleaf any chance the Hoya kerrii hearts are back in stock soon?",
    ago: 4 * HOUR + 20,
    context: null,
    read: false,
  },
  {
    key: "x-n-6003",
    platform: "x",
    kind: "mention",
    author: "Marcus Lee",
    handle: "marcuslee_dev",
    text: "Asked @lumenandleaf what was killing my peace lily and they answered in ten minutes. That's how you do customer service.",
    ago: 1 * DAY + 4 * HOUR,
    context: null,
    read: true,
  },
  {
    key: "x-n-6004",
    platform: "x",
    kind: "mention",
    author: "Zoe Hart",
    handle: "zoehartwrites",
    text: "@lumenandleaf is the 20% off code still working? I'm getting an error at checkout.",
    ago: 2 * DAY + 1 * HOUR,
    context: null,
    read: true,
    replies: [{ after: 14, fromUs: true, text: "Hi Zoe! That code ended on Sunday, but send us a DM and we'll sort you out 💚" }],
  },
  {
    key: "x-n-6005",
    platform: "x",
    kind: "mention",
    author: "Plant Thread Daily",
    handle: "plantthreaddaily",
    text: "Small shops doing plants right, a thread 🧵 1/ @lumenandleaf for their plastic-free packaging",
    ago: 3 * DAY + 2 * HOUR,
    context: null,
    read: true,
  },
  {
    key: "x-n-6006",
    platform: "x",
    kind: "mention",
    author: "Leo Grant",
    handle: "leogrant",
    text: "@lumenandleaf what's the best plant for someone who forgets to water everything?",
    ago: 6 * DAY + 5 * HOUR,
    context: null,
    read: true,
    replies: [{ after: 30, fromUs: true, text: "A ZZ plant, Leo. It honestly prefers being ignored 😄" }],
  },
];

const MINUTE_MS = 60_000;

function accountFor(seed: Seed): DemoAccount {
  if (!seed.account) return DEMO_ACCOUNTS[seed.platform];
  const id: AccountId = `${seed.platform}:demo-${seed.account}`;
  const account = DEMO_ACCOUNT_LIST.find((a) => a.id === id);
  if (!account) throw new Error(`Unknown demo account ${id}`);
  return account;
}

/** The demo inbox, newest first. Deterministic for a given `now`. */
export function demoInboxItems(now: Date = new Date()): InboxItem[] {
  const nowMs = now.getTime();
  return SEEDS.map((seed): InboxItem => {
    const created = nowMs - seed.ago * MINUTE_MS;
    const account = accountFor(seed);
    return {
      id: `${seed.platform}:demo-${seed.key}`,
      platform: seed.platform,
      accountId: account.id,
      kind: seed.kind,
      authorName: seed.author,
      authorHandle: seed.handle,
      authorAvatarUrl: null,
      text: seed.text,
      createdAt: new Date(created).toISOString(),
      contextTitle: seed.context,
      contextUrl: null,
      replyTarget: `demo-${seed.key}`,
      read: seed.read,
      replies: (seed.replies ?? []).map((reply) => ({
        authorName: reply.fromUs ? account.name : seed.author,
        text: reply.text,
        createdAt: new Date(Math.min(created + reply.after * MINUTE_MS, nowMs)).toISOString(),
        fromUs: reply.fromUs,
      })),
    };
  }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** Demo items for some platforms only (the ones that aren't live). */
export function demoInboxItemsFor(platforms: readonly Platform[], now: Date = new Date()): InboxItem[] {
  const wanted = new Set(platforms);
  return demoInboxItems(now).filter((item) => wanted.has(item.platform));
}
