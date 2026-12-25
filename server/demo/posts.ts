/**
 * Sample posts for the demo workspace: the houseplant shop from
 * server/demo/workspace.ts. Times are relative to `now` (whole days and fixed
 * clock times in UTC), so the same `now` always gives the same posts and the
 * calendar always has something in the past and the weeks ahead. Pure.
 *
 * Demo media uses `demo:` URLs, which the UI draws as placeholders instead
 * of loading anything.
 */
import { DEMO_ACCOUNT_LIST, DEMO_ACCOUNTS, demoAccountById } from "./workspace.ts";
import type { AccountId, MediaItem, Platform, PlatformResult, Post, PostStatus } from "../../lib/types.ts";
import { PLATFORMS } from "../../lib/platforms/meta.ts";

export const DEMO_MEDIA_PREFIX = "demo:";

export function isDemoMediaUrl(url: string): boolean {
  return url.startsWith(DEMO_MEDIA_PREFIX);
}

function image(name: string, width = 1080, height = 1350): MediaItem {
  return { url: `${DEMO_MEDIA_PREFIX}${name}`, publicId: null, type: "image", width, height, bytes: null, durationSec: null, format: "jpg" };
}

function video(name: string, durationSec: number, width = 1920, height = 1080): MediaItem {
  return { url: `${DEMO_MEDIA_PREFIX}${name}`, publicId: null, type: "video", width, height, bytes: null, durationSec, format: "mp4" };
}

/** The demo accounts: the main one per platform, plus Instagram's second account. */
const IG = DEMO_ACCOUNTS.instagram.id;
const IG_WORKSHOPS = DEMO_ACCOUNT_LIST.find((a) => a.platform === "instagram" && a.id !== IG)?.id ?? IG;
const FB = DEMO_ACCOUNTS.facebook.id;
const YT = DEMO_ACCOUNTS.youtube.id;
const X = DEMO_ACCOUNTS.x.id;

interface DemoSeed {
  status: PostStatus;
  /** Whole days from today (UTC); negative is the past. */
  day: number;
  /** UTC clock time. */
  hour: number;
  minute: number;
  text: string;
  accounts: AccountId[];
  overrides?: Post["overrides"];
  media?: MediaItem[];
  /** For failed / partial posts: the accounts that failed and why. */
  failures?: Record<AccountId, string>;
}

const SEEDS: DemoSeed[] = [
  {
    status: "published",
    day: -12,
    hour: 9,
    minute: 30,
    text: "Monstera Monday 🌿 Our Thai Constellation finally pushed out a new leaf, and the variegation is unreal. Bright, indirect light and a chunky aroid mix is the whole secret.",
    accounts: [IG, FB],
    media: [image("monstera-leaf.jpg")],
  },
  {
    status: "published",
    day: -10,
    hour: 16,
    minute: 0,
    text: "Repotting 101: if roots are circling the pot or poking out of the drainage holes, it's time. Go up one pot size, not three. Full guide on the blog: https://lumenandleaf.example/repotting",
    accounts: [FB, X],
    overrides: { x: { text: "Repotting rule of thumb: go up ONE pot size, not three. Circling roots = time to move. Full guide: https://lumenandleaf.example/repotting" } },
  },
  {
    status: "published",
    day: -8,
    hour: 18,
    minute: 15,
    text: "Five low-light plants that actually thrive in a north-facing flat: ZZ, snake plant, pothos, cast iron plant and the humble peace lily. Which one's on your windowsill?",
    accounts: [YT],
    overrides: { youtube: { title: "5 Low-Light Houseplants That Actually Thrive (North-Facing Flat Tour)", privacy: "public" } },
    media: [video("low-light-tour.mp4", 412)],
  },
  {
    status: "partial",
    day: -6,
    hour: 12,
    minute: 0,
    text: "Weekend restock is live: calatheas, hoyas and a very small number of pink princess philodendrons. Shop opens 10am Saturday.",
    accounts: [IG, FB, X],
    media: [image("restock-shelf.jpg"), image("pink-princess.jpg")],
    failures: { [X]: "X rejected the post: duplicate content. The same text was already posted recently." },
  },
  {
    status: "published",
    day: -4,
    hour: 8,
    minute: 45,
    text: "Watering check: push a finger two knuckles into the soil. Dry? Water deeply until it drains. Damp? Walk away. Most houseplants die from love, not neglect.",
    accounts: [IG, X],
    overrides: { x: { text: "Watering check: finger two knuckles into the soil. Dry → water deeply. Damp → walk away. Most houseplants die from love, not neglect. 🪴" } },
    media: [image("finger-test.jpg", 1080, 1080)],
  },
  {
    status: "failed",
    day: -2,
    hour: 17,
    minute: 30,
    text: "Behind the scenes at the greenhouse: potting up 200 baby pothos cuttings for the spring workshop.",
    accounts: [IG_WORKSHOPS],
    media: [video("greenhouse-bts.mp4", 38, 1080, 1920)],
    failures: {
      [IG_WORKSHOPS]: "Instagram couldn't fetch the video: the media URL timed out (error 2207026). Try again, or re-upload the video.",
    },
  },
  {
    status: "published",
    day: -1,
    hour: 10,
    minute: 0,
    text: "Customer shelfie of the week goes to Priya's sunroom jungle. 40+ plants and not a single crispy leaf. Tag us for a chance to be featured!",
    accounts: [IG, IG_WORKSHOPS, FB],
    media: [image("shelfie-sunroom.jpg"), image("shelfie-detail.jpg"), image("shelfie-hoya.jpg")],
  },
  {
    status: "scheduled",
    day: 1,
    hour: 9,
    minute: 30,
    text: "New in: the String of Turtles. Tiny, trailing, and happiest in a bright bathroom. Limited stock this week.",
    accounts: [IG, FB, X],
    media: [image("string-of-turtles.jpg")],
  },
  {
    status: "scheduled",
    day: 3,
    hour: 16,
    minute: 0,
    text: "Our winter care checklist: move plants away from radiators, cut watering by half, wipe dust off leaves, and hold the fertiliser until spring.",
    accounts: [FB, X],
    overrides: { x: { text: "Winter plant care in 4 steps: away from radiators, water half as often, dust the leaves, pause the fertiliser till spring. ❄️🌱" } },
  },
  {
    status: "scheduled",
    day: 6,
    hour: 18,
    minute: 0,
    text: "Propagation station tour: how we root pothos, philodendron and tradescantia in water, and when to move them to soil.",
    accounts: [YT, IG],
    overrides: { youtube: { title: "Propagation Station Tour: Water Rooting Pothos, Philodendron & Tradescantia", privacy: "public" } },
    media: [video("propagation-station.mp4", 534)],
  },
  {
    status: "scheduled",
    day: 9,
    hour: 11,
    minute: 15,
    text: "Workshop alert 🌿 Build your own terrarium with us on Saturday. All materials included, 12 seats, tea on the house.",
    accounts: [IG, IG_WORKSHOPS, FB],
    media: [image("terrarium-workshop.jpg", 1080, 1080)],
  },
  {
    status: "scheduled",
    day: 15,
    hour: 9,
    minute: 0,
    text: "Pest patrol: fungus gnats love soggy topsoil. Let the top inch dry out, add yellow sticky traps, and water from the bottom for a fortnight.",
    accounts: [X, FB],
  },
  {
    status: "draft",
    day: 12,
    hour: 14,
    minute: 0,
    text: "Gift guide idea: plants for people who swear they kill everything. ZZ, snake plant, ponytail palm…",
    accounts: [IG_WORKSHOPS],
  },
  {
    status: "published",
    day: -3,
    hour: 7,
    minute: 45,
    text: "Behind the counter: unboxing this week's hoya delivery.",
    accounts: [IG, FB],
    // A Story on both: one vertical photo, no caption.
    overrides: { instagram: { format: "story" }, facebook: { format: "story" } },
    media: [image("hoya-unboxing.jpg", 1080, 1920)],
  },
  {
    status: "scheduled",
    day: 2,
    hour: 17,
    minute: 0,
    text: "Workshop countdown: three seats left for Saturday's terrarium build.",
    accounts: [IG, IG_WORKSHOPS],
    overrides: { instagram: { format: "story" } },
    media: [video("terrarium-teaser.mp4", 15, 1080, 1920)],
  },
  {
    status: "scheduled",
    day: 5,
    hour: 12,
    minute: 30,
    text: "A root-bound snake plant gets a new home in under a minute. Loosen the roots, go up one pot size, water once, done.",
    accounts: [YT, IG],
    // A YouTube Short and an Instagram Reel from the same vertical clip.
    overrides: {
      youtube: { title: "Repotting a Root-Bound Snake Plant in 60 Seconds", privacy: "public", format: "short" },
      instagram: { format: "reel" },
    },
    media: [video("snake-plant-repot.mp4", 58, 1080, 1920)],
  },
  {
    status: "draft",
    day: 0,
    hour: 0,
    minute: 0,
    text: "Thinking about a 'plant hospital' service: bring us your sad plant, we diagnose it for free. Thoughts?",
    accounts: [FB, X],
  },
];

/** Index of the seed whose draft has no planned time (it isn't on the calendar). */
const UNDATED_DRAFT = SEEDS.length - 1;

function utcDay(now: Date, day: number, hour: number, minute: number): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + day, hour, minute));
}

function demoResult(accountId: AccountId, at: string, index: number, error: string | undefined): PlatformResult {
  const account = demoAccountById(accountId);
  const platform = account?.platform ?? "instagram";
  const accountName = account?.name ?? accountId;
  if (error) return { platform, accountName, status: "failed", error, at };
  return { platform, accountName, status: "published", externalId: `demo-${platform}-${index + 1}`, at };
}

/** Platforms of the given accounts, in the standard order. */
function platformsOf(accountIds: readonly AccountId[]): Platform[] {
  const found = new Set(accountIds.map((id) => demoAccountById(id)?.platform).filter((p): p is Platform => Boolean(p)));
  return PLATFORMS.filter((p) => found.has(p));
}

/** About 17 sample posts relative to `now` (Stories, a Reel and a Short among them). Same `now`, same posts. */
export function demoPosts(now: Date = new Date()): Post[] {
  return SEEDS.map((seed, index) => {
    const at = utcDay(now, seed.day, seed.hour, seed.minute);
    const iso = at.toISOString();
    const createdAt = new Date(Math.min(at.getTime(), now.getTime()) - (3 + index) * 86_400_000).toISOString();
    const done = seed.status === "published" || seed.status === "partial" || seed.status === "failed";

    const results: Post["results"] = {};
    if (done) {
      for (const accountId of seed.accounts) {
        results[accountId] = demoResult(accountId, iso, index, seed.failures?.[accountId]);
      }
    }

    return {
      id: `demo-post-${String(index + 1).padStart(2, "0")}`,
      status: seed.status,
      text: seed.text,
      accountIds: seed.accounts,
      platforms: platformsOf(seed.accounts),
      overrides: seed.overrides ?? {},
      media: seed.media ?? [],
      scheduledAt: index === UNDATED_DRAFT ? null : iso,
      publishedAt: seed.status === "published" || seed.status === "partial" ? iso : null,
      results,
      createdAt,
      updatedAt: done ? iso : createdAt,
    };
  });
}

/** One demo post by id. */
export function demoPost(id: string, now: Date = new Date()): Post | null {
  return demoPosts(now).find((p) => p.id === id) ?? null;
}
