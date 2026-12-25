/**
 * Pure helpers for the YouTube and X adapters: OAuth scopes, token expiry,
 * API response -> domain mapping, X's weighted character count and media
 * guards. No framework or server-only imports, so node:test can load it.
 */
import type { AccountId, DailyMetric, DateKey, InboxItem, InboxReply, MediaItem, PostFormat, TopPost } from "../../lib/types.ts";
import { addDays, daysBetween } from "../../lib/range.ts";
import { formatMediaProblems } from "../../lib/posts/formats.ts";

/* ---------------------------------------------------------------- scopes */

export const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/youtube.force-ssl",
  "https://www.googleapis.com/auth/youtube.upload",
] as const;

/**
 * `media` is the current name of the media upload scope; `media.write` is a
 * deprecated alias X still honours. offline.access is what gets a refresh token.
 */
export const X_SCOPES = ["tweet.read", "tweet.write", "users.read", "offline.access", "media"] as const;

/** The scopes from a token response's space-separated `scope`, or the requested ones when absent. */
export function parseScopes(scope: string | undefined | null, fallback: readonly string[]): string[] {
  const granted = (scope ?? "").split(/[\s,]+/).filter(Boolean);
  return granted.length > 0 ? granted : [...fallback];
}

/** Required scopes the user didn't grant (Google lets people untick individual permissions). */
export function missingScopes(granted: readonly string[], required: readonly string[]): string[] {
  const have = new Set(granted);
  return required.filter((s) => !have.has(s));
}

/* ---------------------------------------------------------------- tokens */

export function expiresAtFrom(expiresInSeconds: number | string | undefined | null, now: Date = new Date()): Date | null {
  const secs = Number(expiresInSeconds);
  if (!Number.isFinite(secs) || secs <= 0) return null;
  return new Date(now.getTime() + secs * 1000);
}

/** The access token is unknown-expiry, expired, or expires within `windowMs`. */
export function needsRefresh(expiresAt: Date | null, now: Date, windowMs: number): boolean {
  if (!expiresAt) return true;
  return expiresAt.getTime() - now.getTime() <= windowMs;
}

/* ---------------------------------------------------------------- errors */

/** The platform's own error text from a JSON error body (Google, X and OAuth shapes). */
export function apiErrorMessage(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const err = d.error;
  if (err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  if (typeof err === "string") return typeof d.error_description === "string" ? `${err}: ${d.error_description}` : err;
  if (typeof d.detail === "string") return d.detail;
  if (Array.isArray(d.errors) && d.errors[0] && typeof (d.errors[0] as { message?: unknown }).message === "string") {
    return (d.errors[0] as { message: string }).message;
  }
  if (typeof d.title === "string") return d.title;
  return null;
}

/**
 * A short message that is safe to put in a URL or show on screen: no links,
 * nothing that looks like a token, one line, at most `max` characters.
 */
export function safeErrorText(err: unknown, fallback = "Something went wrong.", max = 160): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  let text = raw
    .replace(/https?:\/\/\S+/gi, "[link]")
    .replace(/\b(?:Bearer|Basic)\s+\S+/gi, "[redacted]")
    .replace(/[A-Za-z0-9._~+/=-]{40,}/g, "[redacted]")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) text = fallback;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/* ----------------------------------------------------------------- media */

/** Only Cloudinary-hosted HTTPS media is fetched server-side (no arbitrary URLs: SSRF guard). */
export function isAllowedMediaUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  return url.hostname === "res.cloudinary.com" || url.hostname.endsWith(".cloudinary.com");
}

export class MediaTooLargeError extends Error {
  readonly maxBytes: number;
  constructor(maxBytes: number) {
    super(`The file is larger than ${Math.round(maxBytes / (1024 * 1024))} MB`);
    this.name = "MediaTooLargeError";
    this.maxBytes = maxBytes;
  }
}

/** Reads a response body into memory, refusing anything over `maxBytes` (checked before and while reading). */
export async function readCapped(response: Response, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new MediaTooLargeError(maxBytes);
  }
  if (!response.body) return new Uint8Array(0);

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new MediaTooLargeError(maxBytes);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

const VIDEO_MIME: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/x-m4v",
  mov: "video/quicktime",
  webm: "video/webm",
  avi: "video/x-msvideo",
  wmv: "video/x-ms-wmv",
  flv: "video/x-flv",
  mpeg: "video/mpeg",
  mpg: "video/mpeg",
  "3gp": "video/3gpp",
  mkv: "video/x-matroska",
};

/** MIME type for a video upload: the served type when it's a video type, else from the format, else video/*. */
export function videoMimeType(contentType: string | null, format: string | null): string {
  const served = contentType?.split(";")[0]?.trim().toLowerCase();
  if (served && served.startsWith("video/")) return served;
  const fromFormat = format ? VIDEO_MIME[format.toLowerCase()] : undefined;
  return fromFormat ?? "video/*";
}

export const X_IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

/** The served image type when X accepts it, else null. */
export function xImageType(contentType: string | null): string | null {
  const t = contentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  const normalized = t === "image/jpg" ? "image/jpeg" : t;
  return (X_IMAGE_TYPES as readonly string[]).includes(normalized) ? normalized : null;
}

/* --------------------------------------------------------------- YouTube */

export const YOUTUBE_TITLE_MAX = 100;
export const YOUTUBE_DESCRIPTION_MAX_BYTES = 5000;

/** YouTube rejects < and > in titles and descriptions. */
export function cleanYoutubeText(text: string): string {
  return text.replace(/[<>]/g, "");
}

/** The video title: the explicit one, else the first line of the text, trimmed to YouTube's limit. */
export function youtubeTitle(title: string | undefined, text: string): string {
  const source = cleanYoutubeText(title?.trim() || text.split("\n").find((line) => line.trim())?.trim() || "");
  const chars = [...source];
  if (chars.length <= YOUTUBE_TITLE_MAX) return source;
  return `${chars.slice(0, YOUTUBE_TITLE_MAX - 1).join("").trimEnd()}…`;
}

export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

export function youtubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export interface YoutubeUploadPlan {
  video: MediaItem;
  /** The `videos.insert` resource (part=snippet,status). */
  resource: { snippet: { title: string; description: string }; status: { privacyStatus: "public" | "unlisted" | "private" } };
  /** Sent as a Short: YouTube classifies it from its shape and length, so nothing else changes. */
  short: boolean;
}

/**
 * What a YouTube upload sends. A Short is an ordinary upload: there is no
 * Shorts endpoint or flag in the Data API, and YouTube treats square or
 * vertical videos up to 3 minutes as Shorts
 * (https://support.google.com/youtube/answer/15424877). So for a Short this
 * only checks the video's shape and length (when known); the title,
 * description and privacy are the same, and nothing like "#Shorts" is added.
 * Throws a readable Error when YouTube can't take it.
 */
export function planYoutubeUpload(input: {
  text: string;
  title?: string;
  privacy?: "public" | "unlisted" | "private";
  media: MediaItem[];
  format?: PostFormat;
}): YoutubeUploadPlan {
  const short = input.format === "short";
  const videos = input.media.filter((m) => m.type === "video");
  if (short) {
    const [problem] = formatMediaProblems("youtube", "short", input.media);
    if (problem) throw new Error(problem);
  } else if (input.media.length !== 1 || videos.length !== 1) {
    throw new Error("A YouTube post needs exactly one video and nothing else.");
  }
  const title = youtubeTitle(input.title, input.text);
  if (!title) throw new Error("Add a title for the YouTube video.");
  const description = cleanYoutubeText(input.text.trim());
  if (utf8Bytes(description) > YOUTUBE_DESCRIPTION_MAX_BYTES) {
    throw new Error("The YouTube description is too long: the limit is 5,000 bytes, and emoji or non-Latin letters take more than one.");
  }
  return {
    video: videos[0],
    resource: { snippet: { title, description }, status: { privacyStatus: input.privacy ?? "public" } },
    short,
  };
}

export interface YtAnalyticsReport {
  columnHeaders?: { name: string }[];
  rows?: (string | number)[][];
}

/** Analytics API rows as objects keyed by column name. */
export function reportRows(report: YtAnalyticsReport): Record<string, string | number>[] {
  const names = (report.columnHeaders ?? []).map((h) => h.name);
  return (report.rows ?? []).map((row) => Object.fromEntries(names.map((name, i) => [name, row[i]])));
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** UTC day of an ISO timestamp. */
export function dayOf(iso: string): DateKey {
  return new Date(iso).toISOString().slice(0, 10);
}

/**
 * Daily YouTube metrics from an Analytics `dimensions=day` report.
 * Subscribers per day are reconstructed by walking the current subscriber
 * count back with each day's net gain (gained - lost). Days the Analytics API
 * hasn't processed yet (usually the last 2-3) count as zero net change and
 * aren't returned. `rows` should cover [since, today] so the walk-back is right.
 */
export function buildYoutubeDailyMetrics(input: {
  accountId: AccountId;
  rows: Record<string, string | number>[];
  currentSubscribers: number | null;
  /** ISO publish times of uploads. */
  uploadTimes: string[];
  since: DateKey;
  until: DateKey;
  today: DateKey;
}): DailyMetric[] {
  const { accountId, rows, currentSubscribers, uploadTimes, since, until, today } = input;
  const byDay = new Map<DateKey, Record<string, string | number>>();
  for (const row of rows) byDay.set(String(row.day), row);

  const uploads = new Map<DateKey, number>();
  for (const t of uploadTimes) {
    if (!t || Number.isNaN(Date.parse(t))) continue;
    const day = dayOf(t);
    uploads.set(day, (uploads.get(day) ?? 0) + 1);
  }

  const followersAtEnd = new Map<DateKey, number | null>();
  let running = currentSubscribers;
  for (let day = today; day >= since; day = addDays(day, -1)) {
    followersAtEnd.set(day, running === null ? null : Math.max(0, Math.round(running)));
    const row = byDay.get(day);
    if (running !== null && row) running -= num(row.subscribersGained) - num(row.subscribersLost);
  }

  const last = until < today ? until : today;
  const out: DailyMetric[] = [];
  for (const day of daysBetween(since, last)) {
    const row = byDay.get(day);
    if (!row) continue;
    const likes = num(row.likes);
    const comments = num(row.comments);
    const shares = num(row.shares);
    out.push({
      platform: "youtube",
      accountId,
      date: day,
      followers: followersAtEnd.get(day) ?? null,
      views: num(row.views),
      reach: null,
      engagements: likes + comments + shares,
      likes,
      comments,
      shares,
      postsPublished: uploads.get(day) ?? 0,
    });
  }
  return out;
}

export interface YtThumbnails {
  default?: { url?: string };
  medium?: { url?: string };
  high?: { url?: string };
  standard?: { url?: string };
}

export interface YtVideo {
  id: string;
  snippet?: { title?: string; publishedAt?: string; thumbnails?: YtThumbnails };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
}

export function pickThumbnail(thumbnails: YtThumbnails | undefined): string | null {
  return thumbnails?.medium?.url ?? thumbnails?.high?.url ?? thumbnails?.standard?.url ?? thumbnails?.default?.url ?? null;
}

/** Top videos from an Analytics `dimensions=video` report, in report order, with titles from videos.list. */
export function mapYoutubeTopPosts(accountId: AccountId, rows: Record<string, string | number>[], videos: YtVideo[], limit: number): TopPost[] {
  const byId = new Map(videos.map((v) => [v.id, v]));
  const out: TopPost[] = [];
  for (const row of rows) {
    const id = String(row.video ?? "");
    const video = byId.get(id);
    if (!id || !video) continue; // deleted or private videos have no snippet
    out.push({
      id,
      platform: "youtube",
      accountId,
      text: video.snippet?.title ?? "",
      url: youtubeWatchUrl(id),
      thumbnailUrl: pickThumbnail(video.snippet?.thumbnails),
      publishedAt: video.snippet?.publishedAt ?? new Date(0).toISOString(),
      views: num(row.views),
      likes: num(row.likes),
      comments: num(row.comments),
      shares: num(row.shares),
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** Fallback when Analytics has no rows yet: lifetime statistics from videos.list, most viewed first. */
export function youtubeVideosToTopPosts(accountId: AccountId, videos: YtVideo[], limit: number): TopPost[] {
  return videos
    .map<TopPost>((v) => ({
      id: v.id,
      platform: "youtube",
      accountId,
      text: v.snippet?.title ?? "",
      url: youtubeWatchUrl(v.id),
      thumbnailUrl: pickThumbnail(v.snippet?.thumbnails),
      publishedAt: v.snippet?.publishedAt ?? new Date(0).toISOString(),
      views: num(v.statistics?.viewCount),
      likes: num(v.statistics?.likeCount),
      comments: num(v.statistics?.commentCount),
      shares: null,
    }))
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0) || b.likes + b.comments - (a.likes + a.comments))
    .slice(0, limit);
}

export interface YtComment {
  id: string;
  snippet?: {
    authorDisplayName?: string;
    authorProfileImageUrl?: string;
    authorChannelId?: { value?: string };
    textOriginal?: string;
    textDisplay?: string;
    publishedAt?: string;
    videoId?: string;
  };
}

export interface YtCommentThread {
  id: string;
  snippet?: { videoId?: string; topLevelComment?: YtComment; canReply?: boolean };
  replies?: { comments?: YtComment[] };
}

function ytAuthorHandle(displayName: string | undefined): string | null {
  return displayName && displayName.startsWith("@") ? displayName : null;
}

/**
 * Comment threads -> inbox items, newest first. The reply target is the
 * thread's top-level comment (YouTube only nests one level). Threads the
 * channel started itself are skipped.
 */
export function mapYoutubeCommentThreads(
  accountId: AccountId,
  threads: YtCommentThread[],
  channelId: string,
  videoTitles: Record<string, string>,
): InboxItem[] {
  const items: InboxItem[] = [];
  for (const thread of threads) {
    const top = thread.snippet?.topLevelComment;
    const s = top?.snippet;
    if (!top || !s) continue;
    if (s.authorChannelId?.value && s.authorChannelId.value === channelId) continue;

    const videoId = thread.snippet?.videoId ?? s.videoId ?? null;
    const replies: InboxReply[] = (thread.replies?.comments ?? [])
      .map((c) => ({
        authorName: c.snippet?.authorDisplayName ?? "YouTube user",
        text: c.snippet?.textOriginal ?? c.snippet?.textDisplay ?? "",
        createdAt: c.snippet?.publishedAt ?? new Date(0).toISOString(),
        fromUs: Boolean(c.snippet?.authorChannelId?.value && c.snippet.authorChannelId.value === channelId),
      }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    items.push({
      id: `youtube:${top.id}`,
      platform: "youtube",
      accountId,
      kind: "comment",
      authorName: s.authorDisplayName ?? "YouTube user",
      authorHandle: ytAuthorHandle(s.authorDisplayName),
      authorAvatarUrl: s.authorProfileImageUrl ?? null,
      text: s.textOriginal ?? s.textDisplay ?? "",
      createdAt: s.publishedAt ?? new Date(0).toISOString(),
      contextTitle: videoId ? (videoTitles[videoId] ?? null) : null,
      contextUrl: videoId ? `${youtubeWatchUrl(videoId)}&lc=${encodeURIComponent(top.id)}` : null,
      replyTarget: top.id,
      read: false,
      replies,
    });
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/* --------------------------------------------------------------------- X */

export const X_TEXT_LIMIT = 280;
export const X_URL_LENGTH = 23;
export const X_MAX_IMAGES = 4;

/** Code point ranges X counts as 1; everything else counts as 2 (twitter-text v3 config). */
const X_LIGHT_RANGES: [number, number][] = [
  [0, 4351],
  [8192, 8205],
  [8208, 8223],
  [8242, 8247],
];

const URL_PATTERN = /https?:\/\/[^\s]+/gi;
const EMOJI = /\p{Extended_Pictographic}/u;

function weightOfText(text: string): number {
  let total = 0;
  const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
  for (const { segment } of segmenter.segment(text)) {
    if (EMOJI.test(segment)) {
      total += 2;
      continue;
    }
    for (const ch of segment) {
      const cp = ch.codePointAt(0) ?? 0;
      total += X_LIGHT_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi) ? 1 : 2;
    }
  }
  return total;
}

/**
 * X's weighted length: links count 23, emoji and CJK count 2, Latin counts 1.
 * Close to twitter-text v3; bare domains without http(s) aren't treated as links.
 */
export function xWeightedLength(input: string): number {
  const text = input.normalize("NFC");
  let total = 0;
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const index = match.index ?? 0;
    total += weightOfText(text.slice(last, index)) + X_URL_LENGTH;
    last = index + match[0].length;
  }
  return total + weightOfText(text.slice(last));
}

export interface XPublicMetrics {
  retweet_count?: number;
  reply_count?: number;
  like_count?: number;
  quote_count?: number;
  bookmark_count?: number;
  impression_count?: number;
}

export interface XTweet {
  id: string;
  text: string;
  created_at?: string;
  author_id?: string;
  conversation_id?: string;
  public_metrics?: XPublicMetrics;
}

export interface XUser {
  id: string;
  name: string;
  username: string;
  profile_image_url?: string;
  public_metrics?: { followers_count?: number };
}

export function xPostUrl(username: string | null | undefined, id: string): string {
  const user = username?.replace(/^@/, "");
  return user ? `https://x.com/${encodeURIComponent(user)}/status/${id}` : `https://x.com/i/web/status/${id}`;
}

/** X serves 48px "_normal" avatars by default; ask for the 400px one. */
export function xAvatarUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  return url.replace(/_normal(\.[a-z0-9]+)?$/i, "_400x400$1");
}

function xInteractions(m: XPublicMetrics | undefined) {
  const likes = num(m?.like_count);
  const comments = num(m?.reply_count);
  const shares = num(m?.retweet_count) + num(m?.quote_count);
  const saves = num(m?.bookmark_count);
  return { likes, comments, shares, saves, views: num(m?.impression_count) };
}

/**
 * Daily X metrics from the account's own posts, attributed to the day each
 * post was published (X has no per-day account analytics in the API).
 * Followers are only known now, so they're set on `until` when it's yesterday
 * or today, and null elsewhere. One entry per day in [since, min(until, today)].
 */
export function aggregateXDaily(input: {
  accountId: AccountId;
  tweets: XTweet[];
  since: DateKey;
  until: DateKey;
  today: DateKey;
  currentFollowers: number | null;
}): DailyMetric[] {
  const { accountId, tweets, since, until, today, currentFollowers } = input;
  const last = until < today ? until : today;
  if (since > last) return [];

  const days = new Map<DateKey, DailyMetric>();
  for (const day of daysBetween(since, last)) {
    days.set(day, {
      platform: "x",
      accountId,
      date: day,
      followers: null,
      views: 0,
      reach: null,
      engagements: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      postsPublished: 0,
    });
  }

  for (const tweet of tweets) {
    if (!tweet.created_at) continue;
    const entry = days.get(dayOf(tweet.created_at));
    if (!entry) continue;
    const m = xInteractions(tweet.public_metrics);
    entry.views += m.views;
    entry.likes += m.likes;
    entry.comments += m.comments;
    entry.shares += m.shares;
    entry.engagements += m.likes + m.comments + m.shares + m.saves;
    entry.postsPublished += 1;
  }

  if (currentFollowers !== null && last >= addDays(today, -1)) {
    const entry = days.get(last);
    if (entry) entry.followers = currentFollowers;
  }
  return [...days.values()];
}

/** The account's posts ranked by interactions (likes + replies + reposts + quotes + bookmarks). */
export function rankXTopPosts(accountId: AccountId, tweets: XTweet[], username: string | null, limit: number): TopPost[] {
  return tweets
    .map((tweet) => {
      const m = xInteractions(tweet.public_metrics);
      const post: TopPost = {
        id: tweet.id,
        platform: "x",
        accountId,
        text: tweet.text,
        url: xPostUrl(username, tweet.id),
        thumbnailUrl: null,
        publishedAt: tweet.created_at ?? new Date(0).toISOString(),
        views: tweet.public_metrics?.impression_count ?? null,
        likes: m.likes,
        comments: m.comments,
        shares: m.shares,
      };
      return { post, score: m.likes + m.comments + m.shares + m.saves };
    })
    .sort((a, b) => b.score - a.score || (b.post.views ?? 0) - (a.post.views ?? 0))
    .slice(0, limit)
    .map((x) => x.post);
}

/** Mentions -> inbox items, newest first, skipping the account's own posts. */
export function mapXMentions(accountId: AccountId, tweets: XTweet[], users: XUser[], ownUserId: string): InboxItem[] {
  const byId = new Map(users.map((u) => [u.id, u]));
  return tweets
    .filter((t) => t.author_id !== ownUserId)
    .map<InboxItem>((t) => {
      const author = t.author_id ? byId.get(t.author_id) : undefined;
      return {
        id: `x:${t.id}`,
        platform: "x",
        accountId,
        kind: "mention",
        authorName: author?.name ?? "X user",
        authorHandle: author?.username ?? null,
        authorAvatarUrl: author?.profile_image_url ?? null,
        text: t.text,
        createdAt: t.created_at ?? new Date(0).toISOString(),
        contextTitle: null,
        contextUrl: xPostUrl(author?.username, t.id),
        replyTarget: t.id,
        read: false,
        replies: [],
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
