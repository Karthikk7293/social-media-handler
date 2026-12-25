/**
 * Demo analytics for "Lumen & Leaf", the houseplant shop the demo workspace
 * manages. One series per account. Deterministic: each day's numbers come
 * from an RNG seeded with the account id and the date, so a given day looks
 * the same on every page load, and the 180-day window always ends yesterday
 * so the demo looks current. Pure: tests import this file directly.
 */
import type { AccountId, DailyMetric, DateKey, Platform, TopPost } from "../../lib/types.ts";
import { DEMO_ACCOUNTS, demoAccountById, type DemoAccount } from "./workspace.ts";
import { intBetween, rngFor } from "./random.ts";
import { addDays, dateKey, daysBetween } from "../../lib/range.ts";

export const DEMO_HISTORY_DAYS = 180;

interface Shape {
  /** Mean daily net follower growth, as a share of the audience. */
  growth: number;
  /** Views multiplier per weekday, Sunday first. */
  weekday: readonly [number, number, number, number, number, number, number];
  /** Shares of engagements that are likes, comments and shares (the rest is saves, clicks, bookmarks). */
  split: readonly [number, number, number];
  /** Cumulative chances of posting 0 and at most 1 time that day (else 2). */
  posts: readonly [number, number];
  /** Reach as a share of views, or null when the platform doesn't report reach. */
  reach: readonly [number, number] | null;
  /** Chance that a day with a post has one that takes off. */
  spike: number;
}

const SHAPES: Record<Platform, Shape> = {
  // Instagram and YouTube get more attention at weekends; Facebook and X are weekday platforms.
  instagram: {
    growth: 0.0011,
    weekday: [1.13, 0.94, 0.96, 0.99, 0.98, 1.02, 1.16],
    split: [0.79, 0.07, 0.05],
    posts: [0.3, 0.86],
    reach: [0.56, 0.7],
    spike: 0.05,
  },
  facebook: {
    growth: 0.0005,
    weekday: [0.85, 1.04, 1.07, 1.05, 1.03, 0.97, 0.83],
    split: [0.68, 0.13, 0.17],
    posts: [0.42, 0.9],
    reach: [0.6, 0.76],
    spike: 0.07,
  },
  youtube: {
    growth: 0.0014,
    weekday: [1.21, 0.92, 0.9, 0.93, 0.95, 1.04, 1.23],
    split: [0.86, 0.09, 0.05],
    posts: [0.8, 0.99],
    reach: null,
    spike: 0.12,
  },
  x: {
    growth: 0.0007,
    weekday: [0.74, 1.06, 1.1, 1.08, 1.06, 1.0, 0.76],
    split: [0.6, 0.1, 0.18],
    posts: [0.15, 0.55],
    reach: null,
    spike: 0.03,
  },
};

/** The demo window: DEMO_HISTORY_DAYS days ending yesterday. */
export function demoWindow(today: Date = new Date()): { since: DateKey; until: DateKey } {
  const until = addDays(dateKey(today), -1);
  return { since: addDays(until, -(DEMO_HISTORY_DAYS - 1)), until };
}

/** The account a demo series is generated for: a demo account, or a real one whose numbers are demo (X with paid reads off). */
export interface DemoTarget {
  id: AccountId;
  platform: Platform;
}

/** The audience profile behind an account's demo numbers. */
function profileFor(target: DemoTarget): DemoAccount {
  const known = demoAccountById(target.id);
  return known && known.platform === target.platform ? known : DEMO_ACCOUNTS[target.platform];
}

/** Every day of the demo window for one account, oldest first. */
export function demoDailyMetrics(target: DemoTarget, today: Date = new Date()): DailyMetric[] {
  const { platform } = target;
  const accountId = target.id;
  const account = profileFor(target);
  const shape = SHAPES[platform];
  const { since, until } = demoWindow(today);
  const days = daysBetween(since, until);

  // Draw every random number up front, in a fixed order per day, so a day's
  // numbers depend only on the account and the date.
  const draws = days.map((date) => {
    const r = rngFor(`analytics:${accountId}:${date}`);
    return {
      posts: r(),
      spike: r(),
      spikeSize: r(),
      noise: r(),
      growth: r(),
      dip: r(),
      dipSize: r(),
      engagement: r(),
      likes: r(),
      comments: r(),
      shares: r(),
      reach: r(),
    };
  });

  // Posting, and the excess attention a post that took off brings (decays over a few days).
  const audienceStep = account.baseFollowers * shape.growth;
  let carry = 0;
  const activity = draws.map((d) => {
    const posts = d.posts < shape.posts[0] ? 0 : d.posts < shape.posts[1] ? 1 : 2;
    const fresh = posts > 0 && d.spike < shape.spike ? 1.6 + d.spikeSize * 3.2 : 0;
    carry = Math.max(fresh, carry * 0.45);
    const excess = carry < 0.05 ? 0 : carry;
    let netAdds = audienceStep * (0.35 + d.growth * 1.3) + excess * audienceStep * 2.5;
    if (d.dip < 0.06 && excess === 0) netAdds = -audienceStep * (0.4 + d.dipSize * 1.8);
    return { posts, excess, netAdds };
  });

  // Anchor yesterday's follower count to the demo account's audience and walk back.
  const followers = new Array<number>(days.length);
  followers[days.length - 1] = account.baseFollowers;
  for (let i = days.length - 1; i > 0; i--) followers[i - 1] = followers[i] - activity[i].netAdds;

  return days.map((date, i) => {
    const d = draws[i];
    const { posts, excess } = activity[i];
    const weekday = shape.weekday[new Date(`${date}T00:00:00Z`).getUTCDay()];
    const wave = 1 + 0.07 * Math.sin((2 * Math.PI * i) / 41);
    const audience = Math.pow(followers[i] / account.baseFollowers, 0.8);
    const views = Math.round(account.baseViews * weekday * wave * audience * (0.82 + d.noise * 0.36) * (1 + excess));

    let engagements = Math.round(views * account.engagementRate * (0.85 + d.engagement * 0.3) * (excess > 0 ? 1.12 : 1));
    const likes = Math.round(engagements * shape.split[0] * (0.95 + d.likes * 0.1));
    const comments = Math.round(engagements * shape.split[1] * (0.85 + d.comments * 0.3));
    const shares = Math.round(engagements * shape.split[2] * (0.85 + d.shares * 0.3));
    engagements = Math.max(engagements, likes + comments + shares);

    const reach = shape.reach ? Math.round(views * (shape.reach[0] + d.reach * (shape.reach[1] - shape.reach[0]))) : null;

    return {
      platform,
      accountId,
      date,
      followers: Math.max(0, Math.round(followers[i])),
      views: Math.max(0, views),
      reach,
      engagements,
      likes,
      comments,
      shares,
      postsPublished: posts,
    };
  });
}

/** The demo days between `since` and `until` (inclusive) that fall in the demo window. */
export function demoSeries(target: DemoTarget, since: DateKey, until: DateKey, today: Date = new Date()): DailyMetric[] {
  return demoDailyMetrics(target, today).filter((m) => m.date >= since && m.date <= until);
}

/* ---------- Top posts ---------- */

/** Captions for demo accounts that aren't the main shop account. */
const DEMO_ACCOUNT_POST_TEXT: Record<AccountId, readonly string[]> = {
  "instagram:demo-leaflab": [
    "Saturday's kokedama class, start to finish: moss, twine and a lot of happy mess.",
    "Next workshop: terrariums for beginners. Six seats, every tool provided.",
    "Propagation station build-along: what you need, and what you really don't.",
    "Student work from this month's macramé plant hanger class.",
    "Soil 101: we mixed five aroid blends and tested the drainage side by side.",
    "Behind the scenes: prepping 40 cuttings for tomorrow's propagation class.",
  ],
};

const DEMO_POST_TEXT: Record<Platform, readonly string[]> = {
  instagram: [
    "Monstera Monday: this one arrived in March with three leaves and just pushed out its ninth. Bright, indirect light and a chunky aroid mix did the work.",
    "Five low-light plants that genuinely cope with a north-facing window. Save this for your next shop visit.",
    "Repotting day, step by step: one pot size up, fresh mix, water once, then leave it alone for a week.",
    "Our new terracotta collection is in. Hand-thrown, unglazed and made to breathe.",
    "Brown leaf tips? It's usually the water, not you. Swipe for the three most common causes.",
    "Behind the scenes at the greenhouse: 400 pothos cuttings rooting for spring.",
    "Calathea leaves fold up at night. Here's a time-lapse of ours saying good night.",
  ],
  facebook: [
    "Terrarium workshop this Saturday: build your own, all materials included. 12 seats left.",
    "We're extending weekend opening hours through December. Come and say hi to the shop cat.",
    "Customer photo of the week: a fiddle leaf fig that's finally happy in its corner.",
    "How often should you water a snake plant? Less than you think. The full guide is on our blog.",
    "Gift cards are back, and every one comes with a free plant-care consultation.",
    "The rare plant restock is live: hoyas, variegated pothos and a few string-of-turtles.",
    "Thank you for 10,000 orders! There's a small thank-you code in this week's newsletter.",
  ],
  youtube: [
    "How to repot a Monstera without the mess (full walkthrough)",
    "10 houseplants that survive low light, tested for six months",
    "Propagating pothos in water vs soil: 30-day results",
    "Saving an overwatered fiddle leaf fig, step by step",
    "Greenhouse tour: where our plants grow before they reach you",
    "Winter houseplant care: light, humidity and watering",
    "Building a self-watering terrarium from scratch",
  ],
  x: [
    "Hot take: most houseplants die from too much love, not too little. Water less.",
    "Restock alert: variegated pothos and Hoya kerrii are back in the online shop.",
    "Quick tip: give your plants a quarter turn every week so they grow evenly.",
    "Which plant should we write a full care guide for next? Reply below.",
    "Our terrarium workshop sold out in two hours. Adding a second date in January.",
    "If your snake plant looks sad, check the roots before you add more water.",
    "Fun fact: a Calathea's leaves move with the light through the day. Plants are busy.",
  ],
};

/** Demo best posts for an account, highest engagement first, published within the last four weeks. */
export function demoTopPosts(target: DemoTarget, limit = 6, today: Date = new Date()): TopPost[] {
  const { platform } = target;
  const account = profileFor(target);
  const shape = SHAPES[platform];
  const texts = DEMO_ACCOUNT_POST_TEXT[target.id] ?? DEMO_POST_TEXT[platform];
  const posts = texts.map((text, index): TopPost => {
    const r = rngFor(`top-post:${target.id}:${index}`);
    const daysAgo = intBetween(r, 1, 28);
    const published = new Date(today.getTime() - daysAgo * 86_400_000);
    published.setUTCHours(intBetween(r, 8, 20), intBetween(r, 0, 59), 0, 0);
    const views = Math.round(account.baseViews * (0.8 + r() * 4.5));
    const engagements = views * account.engagementRate * (1.1 + r() * 1.4);
    return {
      id: `demo-${target.id}-${index}`,
      platform,
      accountId: target.id,
      text,
      url: null,
      thumbnailUrl: null,
      publishedAt: published.toISOString(),
      views,
      likes: Math.round(engagements * shape.split[0]),
      comments: Math.round(engagements * shape.split[1]),
      shares: Math.round(engagements * shape.split[2]),
    };
  });
  return posts
    .sort((a, b) => b.likes + b.comments + (b.shares ?? 0) - (a.likes + a.comments + (a.shares ?? 0)))
    .slice(0, limit);
}
