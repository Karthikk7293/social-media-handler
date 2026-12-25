/**
 * Pure helpers for the Instagram and Facebook adapters: Graph API responses ->
 * the app's shapes, publish planning, Cloudinary URL rewriting.
 *
 * No network, no `server-only`, no `next/*`, no `@/` alias, relative `.ts`
 * imports only, so `node --test` can import this file directly.
 */
import type { AccountId, DailyMetric, DateKey, InboxItem, InboxReply, MediaItem, Platform, PostFormat, TopPost } from "../../lib/types.ts";
import { addDays, daysBetween } from "../../lib/range.ts";
import { formatMediaProblems } from "../../lib/posts/formats.ts";
import { PLATFORM_INFO } from "../../lib/platforms/meta.ts";

// ---------------------------------------------------------------------------
// Raw Graph API shapes (only the fields we read)
// ---------------------------------------------------------------------------

export interface RawInsightValue {
  value?: unknown;
  end_time?: string;
}

export interface RawInsight {
  name: string;
  period?: string;
  values?: RawInsightValue[];
  total_value?: { value?: unknown };
}

export interface RawIgMedia {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
}

export interface RawIgComment {
  id: string;
  text?: string;
  timestamp?: string;
  username?: string;
  from?: { id?: string; username?: string };
  like_count?: number;
  replies?: { data?: RawIgComment[] };
}

export interface RawFbPost {
  id: string;
  message?: string;
  created_time?: string;
  permalink_url?: string;
  full_picture?: string;
  shares?: { count?: number };
  reactions?: { summary?: { total_count?: number } };
  comments?: { summary?: { total_count?: number } };
}

export interface RawFbComment {
  id: string;
  message?: string;
  created_time?: string;
  permalink_url?: string;
  from?: { id?: string; name?: string };
  comments?: { data?: RawFbComment[] };
}

export interface RawParticipant {
  id?: string;
  username?: string;
  name?: string;
}

export interface RawMessage {
  id: string;
  created_time?: string;
  message?: string;
  from?: RawParticipant;
  to?: { data?: RawParticipant[] };
}

export interface RawConversation {
  id: string;
  updated_time?: string | number;
  participants?: { data?: RawParticipant[] };
  messages?: { data?: RawMessage[] };
}

/** Who "we" are on a platform, to tell our own comments/messages from other people's. */
export interface SelfIdentity {
  ids: string[];
  usernames: string[];
}

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;

/** Meta timestamps look like 2026-12-20T10:15:30+0000; make them strict ISO-8601. */
export function toIso(timestamp: string | number | undefined | null): string {
  if (timestamp === undefined || timestamp === null || timestamp === "") return new Date(0).toISOString();
  if (typeof timestamp === "number") {
    // Unix seconds or milliseconds.
    return new Date(timestamp < 1e12 ? timestamp * 1000 : timestamp).toISOString();
  }
  const normalized = timestamp.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
}

/** The UTC day of a timestamp. */
export function dayOf(timestamp: string | undefined | null): DateKey | null {
  if (!timestamp) return null;
  const iso = toIso(timestamp);
  return iso.startsWith("1970-01-01") ? null : iso.slice(0, 10);
}

/** Unix seconds for 00:00 UTC of a day. */
export function unixDayStart(day: DateKey): number {
  return Math.floor(Date.parse(`${day}T00:00:00Z`) / 1000);
}

export function truncate(text: string | undefined | null, max = 80): string | null {
  if (!text) return null;
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  const chars = [...clean];
  return chars.length <= max ? clean : `${chars.slice(0, max - 1).join("")}…`;
}

const URL_PATTERN = /https?:\/\/[^\s<>"]+/;

/** The first http(s) link in a text, without trailing punctuation. */
export function firstUrl(text: string): string | null {
  const match = text.match(URL_PATTERN);
  if (!match) return null;
  return match[0].replace(/[),.;:!?'\]]+$/, "");
}

/** Facebook sometimes returns relative permalinks (videos). */
export function absoluteFacebookUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  return `https://www.facebook.com${url.startsWith("/") ? "" : "/"}${url}`;
}

/** Split [since, until] into chunks of at most `maxDays` days (Page insights allow 90 per call). */
export function chunkRange(since: DateKey, until: DateKey, maxDays: number): { since: DateKey; until: DateKey }[] {
  const out: { since: DateKey; until: DateKey }[] = [];
  for (let start = since; start <= until; start = addDays(start, maxDays)) {
    const end = addDays(start, maxDays - 1);
    out.push({ since: start, until: end < until ? end : until });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Insights
// ---------------------------------------------------------------------------

/**
 * A numeric insight value. Some metrics return an object of counts (e.g.
 * reactions by type); those are summed. Anything else is null.
 */
export function insightNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    let sum = 0;
    let any = false;
    for (const v of Object.values(value as Record<string, unknown>)) {
      const n = insightNumber(v);
      if (n !== null) {
        sum += n;
        any = true;
      }
    }
    return any ? sum : null;
  }
  return null;
}

/** The single number of a total_value insight (falls back to the first value). */
export function totalValue(entry: RawInsight | undefined): number | null {
  if (!entry) return null;
  if (entry.total_value && "value" in entry.total_value) return insightNumber(entry.total_value.value);
  const first = entry.values?.[0];
  return first ? insightNumber(first.value) : null;
}

/**
 * Meta labels a daily value with the END of its day (midnight Pacific time,
 * e.g. 2026-12-21T08:00:00+0000 is the value for 2026-12-20).
 */
export function endTimeToDateKey(endTime: string | undefined): DateKey | null {
  if (!endTime) return null;
  const ms = Date.parse(toIso(endTime));
  if (Number.isNaN(ms) || ms === 0) return null;
  return new Date(ms - DAY_MS).toISOString().slice(0, 10);
}

/** A time-series insight as day -> value. */
export function seriesByDay(entry: RawInsight | undefined): Map<DateKey, number> {
  const out = new Map<DateKey, number>();
  for (const point of entry?.values ?? []) {
    const day = endTimeToDateKey(point.end_time);
    const value = insightNumber(point.value);
    if (day && value !== null) out.set(day, value);
  }
  return out;
}

export function indexInsights(data: RawInsight[] | undefined): Map<string, RawInsight> {
  const out = new Map<string, RawInsight>();
  for (const entry of data ?? []) if (entry && typeof entry.name === "string") out.set(entry.name, entry);
  return out;
}

/** Posts per UTC day within [since, until]. */
export function countByDay(timestamps: (string | undefined)[], since: DateKey, until: DateKey): Map<DateKey, number> {
  const out = new Map<DateKey, number>();
  for (const ts of timestamps) {
    const day = dayOf(ts);
    if (!day || day < since || day > until) continue;
    out.set(day, (out.get(day) ?? 0) + 1);
  }
  return out;
}

/**
 * Follower totals per day, walking back from a known total.
 * `current` is the count at the end of `anchorDay` (and any later day).
 * `netChangeByDay` is the change during each day; the walk stops at the
 * first day whose change is unknown.
 */
export function walkBackFollowers(
  current: number | null,
  anchorDay: DateKey,
  netChangeByDay: Map<DateKey, number>,
  earliest: DateKey,
): Map<DateKey, number> {
  const out = new Map<DateKey, number>();
  if (current === null) return out;
  out.set(anchorDay, current);
  let count = current;
  for (let day = anchorDay; day > earliest; day = addDays(day, -1)) {
    const change = netChangeByDay.get(day);
    if (change === undefined) break;
    count = Math.max(0, count - change);
    out.set(addDays(day, -1), count);
  }
  return out;
}

/**
 * Insights can lag up to 48 hours. When a daily series has data but stops
 * short of `through`, treat the not-yet-reported days as no change so the
 * follower walk-back isn't cut off at the newest day.
 */
export function fillTrailingDays(series: Map<DateKey, number>, through: DateKey): Map<DateKey, number> {
  if (series.size === 0) return series;
  const out = new Map(series);
  const last = [...series.keys()].sort().at(-1) as DateKey;
  for (let day = addDays(last, 1); day <= through; day = addDays(day, 1)) out.set(day, 0);
  return out;
}

/** Followers for a day: walked-back value, or the current total for the anchor day and later. */
export function followersOn(day: DateKey, walked: Map<DateKey, number>, current: number | null, anchorDay: DateKey): number | null {
  const known = walked.get(day);
  if (known !== undefined) return known;
  return day >= anchorDay ? current : null;
}

/** Instagram account metrics requested per day (metric_type=total_value). */
export const IG_DAILY_METRICS = ["views", "reach", "total_interactions", "likes", "comments", "shares", "saves"] as const;

/** One Instagram day from that day's total_value insights. Missing metrics count as 0 (reach as null). */
export function igDailyMetric(
  accountId: AccountId,
  date: DateKey,
  totals: Partial<Record<string, number | null>>,
  extras: { postsPublished: number; followers: number | null },
): DailyMetric {
  const n = (key: string) => totals[key] ?? 0;
  const likes = n("likes");
  const comments = n("comments");
  const shares = n("shares");
  const interactions = totals.total_interactions;
  return {
    platform: "instagram",
    accountId,
    date,
    followers: extras.followers,
    views: n("views"),
    reach: totals.reach ?? null,
    engagements: interactions ?? likes + comments + shares + n("saves"),
    likes,
    comments,
    shares,
    postsPublished: extras.postsPublished,
  };
}

export interface FbPostStats {
  count: number;
  likes: number;
  comments: number;
  shares: number;
}

/** Posts published per day with their reaction/comment/share totals. */
export function fbPostStatsByDay(posts: RawFbPost[], since: DateKey, until: DateKey): Map<DateKey, FbPostStats> {
  const out = new Map<DateKey, FbPostStats>();
  for (const post of posts) {
    const day = dayOf(post.created_time);
    if (!day || day < since || day > until) continue;
    const stats = out.get(day) ?? { count: 0, likes: 0, comments: 0, shares: 0 };
    stats.count += 1;
    stats.likes += post.reactions?.summary?.total_count ?? 0;
    stats.comments += post.comments?.summary?.total_count ?? 0;
    stats.shares += post.shares?.count ?? 0;
    out.set(day, stats);
  }
  return out;
}

/** Facebook Page metrics requested as daily time series. */
export const FB_PAGE_METRICS = {
  views: "page_media_view",
  reach: "page_total_media_view_unique",
  engagements: "page_post_engagements",
  followers: "page_follows",
  follows: "page_daily_follows_unique",
  unfollows: "page_daily_unfollows_unique",
} as const;

export interface FbDailyInput {
  accountId: AccountId;
  since: DateKey;
  until: DateKey;
  /** Insight name -> entry (time series), from one or more chunked responses merged. */
  series: Map<string, Map<DateKey, number>>;
  /** Metrics the API rejected (removed or unsupported). */
  unsupported: Set<string>;
  posts: Map<DateKey, FbPostStats>;
  currentFollowers: number | null;
  /** The day `currentFollowers` describes (yesterday: insights lag a day). */
  anchorDay: DateKey;
}

/**
 * Facebook Page days. Views, reach and engagements are the Page's daily
 * activity; likes/comments/shares are the totals of posts published that day
 * (the Page insights API has no daily comments/shares metric).
 */
export function fbDailyMetrics(input: FbDailyInput): DailyMetric[] {
  const { series, unsupported } = input;
  const get = (metric: string) => series.get(metric) ?? new Map<DateKey, number>();
  const views = get(FB_PAGE_METRICS.views);
  const reach = get(FB_PAGE_METRICS.reach);
  const engagements = get(FB_PAGE_METRICS.engagements);
  const reachSupported = !unsupported.has(FB_PAGE_METRICS.reach) && series.has(FB_PAGE_METRICS.reach);
  const engagementsSupported = !unsupported.has(FB_PAGE_METRICS.engagements) && series.has(FB_PAGE_METRICS.engagements);

  // Followers: page_follows is the lifetime total per day. Without it, walk
  // back from the current total using daily follows - unfollows.
  const totals = get(FB_PAGE_METRICS.followers);
  let walked = new Map<DateKey, number>();
  if (totals.size === 0) {
    const follows = get(FB_PAGE_METRICS.follows);
    const unfollows = get(FB_PAGE_METRICS.unfollows);
    const net = new Map<DateKey, number>();
    if (follows.size > 0) {
      for (const [day, value] of follows) net.set(day, value - (unfollows.get(day) ?? 0));
    }
    walked = walkBackFollowers(input.currentFollowers, input.anchorDay, fillTrailingDays(net, input.anchorDay), input.since);
  }

  return daysBetween(input.since, input.until).map((date) => {
    const post = input.posts.get(date) ?? { count: 0, likes: 0, comments: 0, shares: 0 };
    const followers =
      totals.size > 0
        ? (totals.get(date) ?? (date >= input.anchorDay ? input.currentFollowers : null))
        : followersOn(date, walked, input.currentFollowers, input.anchorDay);
    const engaged = engagements.get(date);
    return {
      platform: "facebook" as const,
      accountId: input.accountId,
      date,
      followers,
      views: views.get(date) ?? 0,
      reach: reachSupported ? (reach.get(date) ?? null) : null,
      engagements: engagementsSupported && engaged !== undefined ? engaged : post.likes + post.comments + post.shares,
      likes: post.likes,
      comments: post.comments,
      shares: post.shares,
      postsPublished: post.count,
    };
  });
}

// ---------------------------------------------------------------------------
// Top posts
// ---------------------------------------------------------------------------

export function igMediaToTopPost(accountId: AccountId, media: RawIgMedia, views: number | null = null): TopPost {
  const isVideo = media.media_type === "VIDEO";
  return {
    id: media.id,
    platform: "instagram",
    accountId,
    text: media.caption ?? "",
    url: media.permalink ?? null,
    thumbnailUrl: (isVideo ? media.thumbnail_url : media.media_url) ?? media.thumbnail_url ?? null,
    publishedAt: toIso(media.timestamp),
    views,
    likes: media.like_count ?? 0,
    comments: media.comments_count ?? 0,
    shares: null,
  };
}

export function fbPostToTopPost(accountId: AccountId, post: RawFbPost, views: number | null = null): TopPost {
  return {
    id: post.id,
    platform: "facebook",
    accountId,
    text: post.message ?? "",
    url: post.permalink_url ?? null,
    thumbnailUrl: post.full_picture ?? null,
    publishedAt: toIso(post.created_time),
    views,
    likes: post.reactions?.summary?.total_count ?? 0,
    comments: post.comments?.summary?.total_count ?? 0,
    shares: post.shares?.count ?? 0,
  };
}

/** Highest likes + comments + shares first; ties go to the newer post. */
export function rankTopPosts(posts: TopPost[], limit: number): TopPost[] {
  const score = (p: TopPost) => p.likes + p.comments + (p.shares ?? 0);
  return [...posts]
    .sort((a, b) => score(b) - score(a) || b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, Math.max(0, limit));
}

// ---------------------------------------------------------------------------
// Inbox
// ---------------------------------------------------------------------------

function isSelf(self: SelfIdentity, who: { id?: string; username?: string } | undefined, fallbackUsername?: string): boolean {
  const id = who?.id;
  if (id && self.ids.includes(id)) return true;
  const username = (who?.username ?? fallbackUsername)?.toLowerCase();
  return Boolean(username && self.usernames.some((u) => u.toLowerCase() === username));
}

function byCreatedAt(a: { createdAt: string }, b: { createdAt: string }): number {
  return a.createdAt.localeCompare(b.createdAt);
}

/** An Instagram comment as an inbox item; null for our own comments. */
export function igCommentToInboxItem(
  accountId: AccountId,
  comment: RawIgComment,
  media: RawIgMedia,
  self: SelfIdentity,
): InboxItem | null {
  if (isSelf(self, comment.from, comment.username)) return null;
  const username = comment.from?.username ?? comment.username ?? null;
  const replies: InboxReply[] = (comment.replies?.data ?? [])
    .map((reply) => {
      const replyUser = reply.from?.username ?? reply.username ?? "Instagram user";
      return {
        authorName: replyUser,
        text: reply.text ?? "",
        createdAt: toIso(reply.timestamp),
        fromUs: isSelf(self, reply.from, reply.username),
      };
    })
    .sort(byCreatedAt);
  return {
    id: `instagram:${comment.id}`,
    platform: "instagram",
    accountId,
    kind: "comment",
    authorName: username ?? "Instagram user",
    authorHandle: username,
    authorAvatarUrl: null,
    text: comment.text ?? "",
    createdAt: toIso(comment.timestamp),
    contextTitle: truncate(media.caption) ?? "Instagram post",
    contextUrl: media.permalink ?? null,
    replyTarget: comment.id,
    read: false,
    replies,
  };
}

/** A Facebook Page comment as an inbox item; null for the Page's own comments. */
export function fbCommentToInboxItem(accountId: AccountId, comment: RawFbComment, post: RawFbPost, pageId: string): InboxItem | null {
  if (comment.from?.id === pageId) return null;
  const replies: InboxReply[] = (comment.comments?.data ?? [])
    .map((reply) => ({
      authorName: reply.from?.name ?? "Facebook user",
      text: reply.message ?? "",
      createdAt: toIso(reply.created_time),
      fromUs: reply.from?.id === pageId,
    }))
    .sort(byCreatedAt);
  return {
    id: `facebook:${comment.id}`,
    platform: "facebook",
    accountId,
    kind: "comment",
    authorName: comment.from?.name ?? "Facebook user",
    authorHandle: null,
    authorAvatarUrl: null,
    text: comment.message ?? "",
    createdAt: toIso(comment.created_time),
    contextTitle: truncate(post.message) ?? "Facebook post",
    contextUrl: comment.permalink_url ?? post.permalink_url ?? null,
    replyTarget: comment.id,
    read: false,
    replies,
  };
}

/**
 * The newest message from the other person in a conversation, with our later
 * messages as replies. Null when the other person hasn't written (or we
 * can't tell who they are).
 */
export function conversationToInboxItem(
  accountId: AccountId,
  platform: Platform,
  conversation: RawConversation,
  self: SelfIdentity,
): InboxItem | null {
  const messages = [...(conversation.messages?.data ?? [])].sort((a, b) => toIso(b.created_time).localeCompare(toIso(a.created_time)));
  const incomingIndex = messages.findIndex((m) => m.from && !isSelf(self, m.from));
  if (incomingIndex === -1) return null;
  const incoming = messages[incomingIndex];

  const other =
    (conversation.participants?.data ?? []).find((p) => p.id === incoming.from?.id) ??
    incoming.from ??
    (conversation.participants?.data ?? []).find((p) => !isSelf(self, p));
  if (!other?.id) return null;

  const fallbackName = platform === "instagram" ? "Instagram user" : "Facebook user";
  const replies: InboxReply[] = messages
    .slice(0, incomingIndex)
    .map((m) => ({
      authorName: m.from?.name ?? m.from?.username ?? fallbackName,
      text: m.message || "(attachment)",
      createdAt: toIso(m.created_time),
      fromUs: isSelf(self, m.from),
    }))
    .sort(byCreatedAt);

  return {
    id: `${platform}:${incoming.id}`,
    platform,
    accountId,
    kind: "message",
    authorName: other.name ?? other.username ?? fallbackName,
    authorHandle: other.username ?? null,
    authorAvatarUrl: null,
    text: incoming.message || "(attachment)",
    createdAt: toIso(incoming.created_time),
    contextTitle: null,
    contextUrl: null,
    replyTarget: other.id,
    read: false,
    replies,
  };
}

/** Newest first, deduplicated by id. */
export function sortInbox(items: InboxItem[]): InboxItem[] {
  const seen = new Set<string>();
  return [...items]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)));
}

/** Meta's 24-hour messaging window, explained when a send is rejected. */
export function messagingErrorMessage(platform: Platform, raw: string): string {
  const name = platform === "instagram" ? "Instagram" : "Facebook";
  if (/window|outside|24.?hour|allowed|2534022|2018278|551|1545041|not available/i.test(raw)) {
    return `${name} only allows replies within 24 hours of the person's last message. (${raw})`;
  }
  return `Couldn't send the ${name} message: ${raw}`;
}

// ---------------------------------------------------------------------------
// Cloudinary
// ---------------------------------------------------------------------------

function isCloudinaryUpload(url: URL, resource: "image" | "video" | null): boolean {
  if (!url.hostname.endsWith("res.cloudinary.com")) return false;
  if (resource) return url.pathname.includes(`/${resource}/upload/`);
  return url.pathname.includes("/upload/");
}

function isCloudinaryUrl(rawUrl: string, resource: "image" | "video"): boolean {
  try {
    return isCloudinaryUpload(new URL(rawUrl), resource);
  } catch {
    return false;
  }
}

/**
 * Insert a transformation right after `/upload/` in a Cloudinary delivery
 * URL. Other URLs, and URLs that already start with that transformation,
 * come back unchanged.
 */
export function cloudinaryTransformUrl(rawUrl: string, transformation: string, resource: "image" | "video" | null = null): string {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return rawUrl;
  }
  if (!transformation || !isCloudinaryUpload(url, resource)) return rawUrl;
  const marker = "/upload/";
  const at = url.pathname.indexOf(marker) + marker.length;
  const rest = url.pathname.slice(at);
  if (rest.startsWith(`${transformation}/`)) return rawUrl;
  url.pathname = `${url.pathname.slice(0, at)}${transformation}/${rest}`;
  return url.toString();
}

function withExtension(rawUrl: string, ext: string): string {
  const url = new URL(rawUrl);
  const slash = url.pathname.lastIndexOf("/");
  const last = url.pathname.slice(slash + 1);
  const dot = last.lastIndexOf(".");
  if (dot > 0) url.pathname = `${url.pathname.slice(0, slash + 1)}${last.slice(0, dot)}.${ext}`;
  return url.toString();
}

/**
 * Instagram only accepts JPEG images. For Cloudinary images, ask Cloudinary
 * to deliver a JPEG (`f_jpg,q_auto`) and make the extension match.
 */
export function cloudinaryJpegUrl(rawUrl: string, transformation = "f_jpg,q_auto"): string {
  if (!isCloudinaryUrl(rawUrl, "image")) return rawUrl;
  return withExtension(cloudinaryTransformUrl(rawUrl, transformation, "image"), "jpg");
}

/** Instagram wants MP4/MOV video; convert other Cloudinary formats to MP4. */
export function instagramVideoUrl(item: MediaItem): string {
  const format = (item.format ?? item.url.split("?")[0].split(".").pop() ?? "").toLowerCase();
  if (format === "mp4" || format === "mov" || !isCloudinaryUrl(item.url, "video")) return item.url;
  return withExtension(cloudinaryTransformUrl(item.url, "f_mp4", "video"), "mp4");
}

// ---------------------------------------------------------------------------
// Publish planning
// ---------------------------------------------------------------------------

export type IgPublishPlan =
  | { kind: "image"; caption: string; imageUrl: string }
  | { kind: "reel"; caption: string; videoUrl: string }
  | { kind: "carousel"; caption: string; children: { type: "image" | "video"; url: string }[] }
  | { kind: "story"; mediaType: "image" | "video"; url: string };

/** Throws the first format problem (Reel, Story) as a readable Error. */
function assertFormatMedia(platform: Platform, format: PostFormat, media: MediaItem[]): void {
  const [problem] = formatMediaProblems(platform, format, media);
  if (problem) throw new Error(problem);
}

/**
 * How an Instagram post goes out: one image, one reel, a carousel of 2-10
 * items, or a story (one image or video, no caption). `format` "post" (the
 * default) keeps the original behaviour: a single video goes out as a reel.
 * Throws a readable Error when Instagram can't take the post.
 */
export function planInstagramPublish(text: string, media: MediaItem[], format: PostFormat = "post"): IgPublishPlan {
  const info = PLATFORM_INFO.instagram;
  const urlFor = (item: MediaItem) => (item.type === "image" ? cloudinaryJpegUrl(item.url) : instagramVideoUrl(item));

  if (format === "story") {
    // Stories have no caption, so the text isn't checked or sent.
    assertFormatMedia("instagram", "story", media);
    const [item] = media;
    return { kind: "story", mediaType: item.type, url: urlFor(item) };
  }

  const caption = text.trim();
  if ([...caption].length > info.textLimit) {
    throw new Error(`Instagram captions can be at most ${info.textLimit} characters.`);
  }

  if (format === "reel") {
    assertFormatMedia("instagram", "reel", media);
    return { kind: "reel", caption, videoUrl: urlFor(media[0]) };
  }

  if (media.length === 0) throw new Error("Instagram posts need at least one photo or video; text-only posts aren't possible.");
  if (media.length > info.maxImages) throw new Error(`Instagram carousels can have at most ${info.maxImages} items.`);

  if (media.length === 1) {
    const [item] = media;
    return item.type === "video"
      ? { kind: "reel", caption, videoUrl: urlFor(item) }
      : { kind: "image", caption, imageUrl: urlFor(item) };
  }
  return { kind: "carousel", caption, children: media.map((item) => ({ type: item.type, url: urlFor(item) })) };
}

/** Form fields for one `POST /{ig-user-id}/media` container call. */
export type IgContainerParams = Record<string, string | boolean | undefined>;

/**
 * The container request for a single-container plan (everything but a
 * carousel, which needs one container per item first):
 * - image: `image_url` + caption
 * - reel: `media_type=REELS` + `video_url` + caption, also shared to the feed
 * - story: `media_type=STORIES` + `image_url` or `video_url`, no caption
 * https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
 */
export function instagramContainerParams(plan: Exclude<IgPublishPlan, { kind: "carousel" }>): IgContainerParams {
  switch (plan.kind) {
    case "image":
      return { image_url: plan.imageUrl, caption: plan.caption || undefined };
    case "reel":
      return { media_type: "REELS", video_url: plan.videoUrl, caption: plan.caption || undefined, share_to_feed: true };
    case "story":
      return plan.mediaType === "image"
        ? { media_type: "STORIES", image_url: plan.url }
        : { media_type: "STORIES", video_url: plan.url };
  }
}

/** Shown when a creator (non-business) account tries to publish a Story. */
export const IG_STORY_BUSINESS_ONLY =
  "Instagram only lets business accounts publish Stories through its API. Switch this account to a business account in Instagram's settings.";

/**
 * Whether an Instagram account is a business account, from `account_type`
 * on Instagram Login's `/me` ("BUSINESS" or "MEDIA_CREATOR"; the docs write
 * them as "Business" and "Media_Creator"). null when unknown.
 */
export function isInstagramBusiness(accountType: string | null | undefined): boolean | null {
  const type = accountType?.trim().toUpperCase();
  if (!type) return null;
  if (type === "BUSINESS") return true;
  if (type === "MEDIA_CREATOR" || type === "CREATOR" || type === "PERSONAL") return false;
  return null;
}

/** Meta's answer when a creator account creates a Story container: "(#10) The user is not an Instagram Business". */
export function isNotBusinessError(message: string): boolean {
  return /\bnot an? instagram business\b/i.test(message);
}

export type FbPublishPlan =
  | { kind: "text"; message: string; link: string | null }
  | { kind: "photo"; caption: string; url: string }
  | { kind: "photos"; message: string; urls: string[] }
  | { kind: "video"; description: string; url: string }
  | { kind: "photo-story"; url: string }
  | { kind: "video-story"; url: string };

/**
 * How a Facebook Page post goes out: text (with its first link previewed),
 * one photo, a multi-photo post, one video, or a photo or video story (no
 * text; video at most 60 seconds).
 */
export function planFacebookPublish(text: string, media: MediaItem[], format: PostFormat = "post"): FbPublishPlan {
  const info = PLATFORM_INFO.facebook;

  if (format === "story") {
    assertFormatMedia("facebook", "story", media);
    const [item] = media;
    // Stories take JPEG/PNG/BMP/GIF/TIFF; ask Cloudinary for a JPEG so WebP uploads work too.
    return item.type === "image" ? { kind: "photo-story", url: cloudinaryJpegUrl(item.url) } : { kind: "video-story", url: item.url };
  }

  const message = text.trim();
  if ([...message].length > info.textLimit) throw new Error(`Facebook posts can be at most ${info.textLimit} characters.`);
  const videos = media.filter((m) => m.type === "video");
  const images = media.filter((m) => m.type === "image");
  if (videos.length > 0 && images.length > 0) throw new Error("A Facebook post can have photos or one video, not both.");
  if (videos.length > info.maxVideos) throw new Error("A Facebook post can have only one video.");
  if (images.length > info.maxImages) throw new Error(`A Facebook post can have at most ${info.maxImages} photos.`);

  if (videos.length === 1) return { kind: "video", description: message, url: videos[0].url };
  if (images.length === 1) return { kind: "photo", caption: message, url: images[0].url };
  if (images.length > 1) return { kind: "photos", message, urls: images.map((m) => m.url) };
  if (!message) throw new Error("A Facebook post needs text, photos or a video.");
  return { kind: "text", message, link: firstUrl(message) };
}

/**
 * The Page Stories API calls (https://developers.facebook.com/docs/page-stories-api):
 * - photo: upload unpublished to `/{page-id}/photos`, then `/{page-id}/photo_stories` with its id;
 * - video: `/{page-id}/video_stories` upload_phase=start, hand the hosted file
 *   to the returned rupload.facebook.com URL (`file_url` header), then
 *   upload_phase=finish with the video id.
 */
export const fbStoryRequests = {
  photoUpload: (url: string) => ({ url, published: false }),
  photoStory: (photoId: string) => ({ photo_id: photoId }),
  videoStart: () => ({ upload_phase: "start" }),
  /** Headers for the rupload call: the Page token goes in `Authorization: OAuth`, the file by URL. */
  hostedUploadHeaders: (token: string, fileUrl: string): Record<string, string> => ({ Authorization: `OAuth ${token}`, file_url: fileUrl }),
  videoFinish: (videoId: string) => ({ upload_phase: "finish", video_id: videoId }),
};

/** The upload URL gets the Page token in a header, so it must be Meta's rupload host. */
export function isRuploadUrl(value: string | undefined | null): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "rupload.facebook.com";
  } catch {
    return false;
  }
}

export interface RawFbVideoStatus {
  status?: {
    video_status?: string;
    uploading_phase?: { status?: string; bytes_transfered?: number };
    processing_phase?: { status?: string; error?: { message?: string } };
  };
}

/** Where a video upload stands, from `GET /{video-id}?fields=status`. */
export function fbVideoUploadState(raw: RawFbVideoStatus | null | undefined): { state: "uploaded" | "pending" | "error"; error: string | null } {
  const status = raw?.status;
  const video = status?.video_status?.toLowerCase();
  const uploading = status?.uploading_phase?.status?.toLowerCase();
  const processing = status?.processing_phase?.status?.toLowerCase();
  if (video === "error" || video === "expired" || uploading === "error" || processing === "error") {
    const detail = status?.processing_phase?.error?.message ?? (video === "expired" ? "the upload expired" : null);
    return { state: "error", error: detail };
  }
  if (uploading === "complete" || video === "ready" || video === "processing" || video === "upload_complete") return { state: "uploaded", error: null };
  return { state: "pending", error: null };
}

// ---------------------------------------------------------------------------
// Connect
// ---------------------------------------------------------------------------

export interface RawPage {
  id: string;
  name?: string;
  username?: string;
  access_token?: string;
  picture?: { data?: { url?: string } };
}

/**
 * The Pages to connect: every Page the user granted that came with a Page
 * token, or only FACEBOOK_PAGE_ID when that is set.
 */
export function selectPages<T extends RawPage>(pages: T[], onlyId?: string | null): T[] {
  const usable = pages.filter((p) => typeof p.id === "string" && typeof p.access_token === "string" && p.access_token !== "");
  if (usable.length === 0) {
    throw new Error(
      pages.length === 0
        ? "No Facebook Page was shared with the app. Connect again and select at least one Page when Facebook asks."
        : "Facebook didn't return a Page token. Make sure you can manage the Page (full control or content tasks) and connect again.",
    );
  }
  if (!onlyId) return usable;
  const match = usable.filter((p) => p.id === onlyId);
  if (match.length === 0) {
    throw new Error(`The Page set in FACEBOOK_PAGE_ID (${onlyId}) wasn't shared with the app. Connect again and select that Page.`);
  }
  return match;
}

/** Instagram's code exchange answers either { data: [ {...} ] } or the object itself. */
export function parseInstagramCodeResponse(body: unknown): { accessToken: string; permissions: string[] } | null {
  if (!body || typeof body !== "object") return null;
  const root = body as Record<string, unknown>;
  const entry = (Array.isArray(root.data) ? root.data[0] : root) as Record<string, unknown> | undefined;
  if (!entry || typeof entry.access_token !== "string") return null;
  const raw = entry.permissions;
  const permissions = Array.isArray(raw)
    ? raw.filter((p): p is string => typeof p === "string")
    : typeof raw === "string"
      ? raw.split(",").map((p) => p.trim()).filter(Boolean)
      : [];
  return { accessToken: entry.access_token, permissions };
}

/** Instagram may append `#_` to the code in the redirect; it isn't part of the code. */
export function cleanInstagramCode(code: string): string {
  return code.replace(/#_?$/, "").trim();
}
