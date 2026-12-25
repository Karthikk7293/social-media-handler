import test from "node:test";
import assert from "node:assert/strict";
import type { MediaItem } from "../lib/types.ts";
import {
  MediaTooLargeError,
  X_SCOPES,
  YOUTUBE_SCOPES,
  aggregateXDaily,
  apiErrorMessage,
  buildYoutubeDailyMetrics,
  cleanYoutubeText,
  expiresAtFrom,
  isAllowedMediaUrl,
  mapXMentions,
  mapYoutubeCommentThreads,
  mapYoutubeTopPosts,
  missingScopes,
  needsRefresh,
  parseScopes,
  planYoutubeUpload,
  rankXTopPosts,
  readCapped,
  reportRows,
  safeErrorText,
  utf8Bytes,
  videoMimeType,
  xAvatarUrl,
  xImageType,
  xPostUrl,
  xWeightedLength,
  youtubeTitle,
  youtubeVideosToTopPosts,
  type XTweet,
} from "../server/platforms/google-x-mapping.ts";

/* ---------------------------------------------------------------- tokens */

test("token expiry and refresh window", () => {
  const now = new Date("2026-12-23T10:00:00Z");
  assert.equal(expiresAtFrom(3600, now)?.toISOString(), "2026-12-23T11:00:00.000Z");
  assert.equal(expiresAtFrom("7200", now)?.toISOString(), "2026-12-23T12:00:00.000Z");
  assert.equal(expiresAtFrom(undefined, now), null);
  assert.equal(expiresAtFrom(0, now), null);

  const twoMin = 2 * 60_000;
  assert.equal(needsRefresh(null, now, twoMin), true, "unknown expiry refreshes");
  assert.equal(needsRefresh(new Date("2026-12-23T10:01:00Z"), now, twoMin), true, "expiring within the window");
  assert.equal(needsRefresh(new Date("2026-12-23T09:00:00Z"), now, twoMin), true, "already expired");
  assert.equal(needsRefresh(new Date("2026-12-23T10:30:00Z"), now, twoMin), false);
});

test("scopes are parsed and checked", () => {
  assert.deepEqual(parseScopes("a b  c", ["x"]), ["a", "b", "c"]);
  assert.deepEqual(parseScopes(undefined, ["x", "y"]), ["x", "y"]);
  assert.deepEqual(missingScopes([...YOUTUBE_SCOPES], YOUTUBE_SCOPES), []);
  assert.deepEqual(missingScopes(YOUTUBE_SCOPES.slice(0, 2), YOUTUBE_SCOPES), YOUTUBE_SCOPES.slice(2));
  assert.ok(X_SCOPES.includes("offline.access"), "X needs offline.access for a refresh token");
  assert.ok(X_SCOPES.includes("media"), "X needs the media scope to upload images");
});

/* ---------------------------------------------------------------- errors */

test("error text is short and never carries tokens or links", () => {
  const msg = safeErrorText(new Error("Bad token ya29.a0AfB_byC1234567890abcdefghijklmnopqrstuvwxyzABCDEF at https://oauth2.googleapis.com/token?x=1"));
  assert.ok(!msg.includes("ya29"), msg);
  assert.ok(!msg.includes("googleapis"), msg);
  assert.match(msg, /\[redacted\]/);
  assert.match(msg, /\[link\]/);
  assert.equal(safeErrorText(new Error("Bearer abc.def")), "[redacted]");
  assert.equal(safeErrorText(null, "fallback"), "fallback");
  assert.ok(safeErrorText(new Error("x".repeat(30) + " " + "y ".repeat(200))).length <= 160);
});

test("platform error bodies are read", () => {
  assert.equal(apiErrorMessage({ error: { code: 403, message: "quotaExceeded" } }), "quotaExceeded");
  assert.equal(apiErrorMessage({ error: "invalid_grant", error_description: "Bad Request" }), "invalid_grant: Bad Request");
  assert.equal(apiErrorMessage({ detail: "Too Many Requests", title: "x" }), "Too Many Requests");
  assert.equal(apiErrorMessage({ errors: [{ message: "duplicate content" }] }), "duplicate content");
  assert.equal(apiErrorMessage("nope"), null);
});

/* ----------------------------------------------------------------- media */

test("only Cloudinary HTTPS media is fetched", () => {
  assert.equal(isAllowedMediaUrl("https://res.cloudinary.com/demo/video/upload/v1/a.mp4"), true);
  assert.equal(isAllowedMediaUrl("http://res.cloudinary.com/demo/a.mp4"), false);
  assert.equal(isAllowedMediaUrl("https://res.cloudinary.com.evil.com/a.mp4"), false);
  assert.equal(isAllowedMediaUrl("https://169.254.169.254/latest/meta-data"), false);
  assert.equal(isAllowedMediaUrl("https://user:pw@res.cloudinary.com/a.mp4"), false);
  assert.equal(isAllowedMediaUrl("not a url"), false);
});

test("readCapped reads bodies and refuses oversized ones", async () => {
  const bytes = await readCapped(new Response(new Uint8Array([1, 2, 3, 4])), 10);
  assert.deepEqual([...bytes], [1, 2, 3, 4]);

  await assert.rejects(readCapped(new Response(new Uint8Array(20)), 10), MediaTooLargeError);
  const declared = new Response("small", { headers: { "content-length": "999999" } });
  await assert.rejects(readCapped(declared, 10), MediaTooLargeError);
});

test("media types", () => {
  assert.equal(videoMimeType("video/mp4", "mp4"), "video/mp4");
  assert.equal(videoMimeType("application/octet-stream", "mov"), "video/quicktime");
  assert.equal(videoMimeType(null, null), "video/*");
  assert.equal(xImageType("image/jpg"), "image/jpeg");
  assert.equal(xImageType("image/png; charset=binary"), "image/png");
  assert.equal(xImageType("image/heic"), null);
});

/* --------------------------------------------------------------- YouTube */

test("YouTube titles and descriptions", () => {
  assert.equal(youtubeTitle("  My <best> video ", "ignored"), "My best video");
  assert.equal(youtubeTitle(undefined, "\n\nFirst line here\nsecond"), "First line here");
  const long = youtubeTitle(undefined, "a".repeat(150));
  assert.equal([...long].length, 100);
  assert.ok(long.endsWith("…"));
  assert.equal(youtubeTitle(undefined, "   "), "");
  assert.equal(cleanYoutubeText("a <b> c"), "a b c");
  assert.equal(utf8Bytes("é"), 2);
});

test("YouTube uploads: a regular video and a Short send the same metadata", () => {
  const clip = (width: number | null, height: number | null, durationSec: number | null): MediaItem => ({
    url: "https://res.cloudinary.com/demo/video/upload/v1/clip.mp4",
    publicId: "smh/clip",
    type: "video",
    width,
    height,
    bytes: 1000,
    durationSec,
    format: "mp4",
  });
  const base = { text: "Repot <fast>", title: "Repot in 60 seconds", privacy: "unlisted" as const };

  // No format: exactly as before.
  const video = planYoutubeUpload({ ...base, media: [clip(1920, 1080, 600)] });
  assert.deepEqual(video.resource, {
    snippet: { title: "Repot in 60 seconds", description: "Repot fast" },
    status: { privacyStatus: "unlisted" },
  });
  assert.equal(video.short, false);

  // A Short is the same upload: no #Shorts added, nothing else changed.
  const short = planYoutubeUpload({ ...base, media: [clip(1080, 1920, 58)], format: "short" });
  assert.deepEqual(short.resource, video.resource);
  assert.equal(short.short, true);
  assert.ok(!JSON.stringify(short.resource).includes("#Shorts"));
  assert.equal(planYoutubeUpload({ text: "", title: "Square", media: [clip(1080, 1080, 180)], format: "short" }).resource.status.privacyStatus, "public");
  // Unknown size and length can't be checked here; YouTube decides.
  assert.equal(planYoutubeUpload({ ...base, media: [clip(null, null, null)], format: "short" }).short, true);

  assert.throws(() => planYoutubeUpload({ ...base, media: [clip(1920, 1080, 30)], format: "short" }), /vertical or square/);
  assert.throws(() => planYoutubeUpload({ ...base, media: [clip(1080, 1920, 181)], format: "short" }), /up to 3 minutes/);
  assert.throws(() => planYoutubeUpload({ ...base, media: [], format: "short" }), /YouTube Short needs one video/);
  assert.throws(() => planYoutubeUpload({ ...base, media: [] }), /exactly one video/);
  assert.throws(() => planYoutubeUpload({ text: "", media: [clip(1080, 1920, 30)], format: "short" }), /Add a title/);
});

test("Analytics rows become objects by column name", () => {
  const rows = reportRows({
    columnHeaders: [{ name: "day" }, { name: "views" }],
    rows: [
      ["2026-12-01", 10],
      ["2026-12-02", 12],
    ],
  });
  assert.deepEqual(rows, [
    { day: "2026-12-01", views: 10 },
    { day: "2026-12-02", views: 12 },
  ]);
  assert.deepEqual(reportRows({}), []);
});

test("YouTube daily metrics walk subscribers back from today", () => {
  const row = (day: string, gained: number, lost: number, extra: Partial<Record<string, number>> = {}) => ({
    day,
    views: 100,
    likes: 5,
    comments: 2,
    shares: 1,
    subscribersGained: gained,
    subscribersLost: lost,
    ...extra,
  });
  const metrics = buildYoutubeDailyMetrics({
    accountId: "youtube:UCme",
    // Dec 22-23 not processed yet (Analytics lag).
    rows: [row("2026-12-18", 3, 1), row("2026-12-19", 5, 0), row("2026-12-20", 2, 2), row("2026-12-21", 10, 0, { views: 400 })],
    currentSubscribers: 1000,
    uploadTimes: ["2026-12-19T15:00:00Z", "2026-12-19T23:59:00Z", "2026-12-20T00:00:01Z", "bogus"],
    since: "2026-12-18",
    until: "2026-12-22",
    today: "2026-12-23",
  });
  assert.deepEqual(
    metrics.map((m) => m.date),
    ["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21"],
    "only days the Analytics API has data for",
  );
  // End of Dec 21 = 1000 (no data for 22, 23); Dec 20 = 1000 - 10; Dec 19 = 990 - 0; Dec 18 = 990 - 5.
  assert.deepEqual(
    metrics.map((m) => m.followers),
    [985, 990, 990, 1000],
  );
  assert.equal(metrics[3].views, 400);
  assert.equal(metrics[0].engagements, 8);
  assert.equal(metrics[0].reach, null);
  assert.deepEqual(
    metrics.map((m) => m.postsPublished),
    [0, 2, 1, 0],
  );
  assert.ok(metrics.every((m) => m.platform === "youtube" && m.accountId === "youtube:UCme"));

  const hidden = buildYoutubeDailyMetrics({
    accountId: "youtube:UCme",
    rows: [row("2026-12-18", 1, 0)],
    currentSubscribers: null,
    uploadTimes: [],
    since: "2026-12-18",
    until: "2026-12-18",
    today: "2026-12-23",
  });
  assert.equal(hidden[0].followers, null);
});

test("YouTube top videos keep report order and skip unknown videos", () => {
  const top = mapYoutubeTopPosts(
    "youtube:UCme",
    [
      { video: "b", views: 900, likes: 40, comments: 5, shares: 3 },
      { video: "gone", views: 500, likes: 1, comments: 0, shares: 0 },
      { video: "a", views: 300, likes: 10, comments: 1, shares: 0 },
    ],
    [
      { id: "a", snippet: { title: "A", publishedAt: "2026-11-01T00:00:00Z", thumbnails: { default: { url: "https://i.ytimg.com/a.jpg" } } } },
      { id: "b", snippet: { title: "B", publishedAt: "2026-11-02T00:00:00Z", thumbnails: { medium: { url: "https://i.ytimg.com/b.jpg" } } } },
    ],
    10,
  );
  assert.deepEqual(
    top.map((p) => [p.id, p.views, p.text]),
    [
      ["b", 900, "B"],
      ["a", 300, "A"],
    ],
  );
  assert.equal(top[0].url, "https://www.youtube.com/watch?v=b");
  assert.equal(top[0].thumbnailUrl, "https://i.ytimg.com/b.jpg");
  assert.equal(top[0].accountId, "youtube:UCme");

  const fallback = youtubeVideosToTopPosts(
    "youtube:UCme",
    [
      { id: "x", statistics: { viewCount: "5", likeCount: "1", commentCount: "0" } },
      { id: "y", statistics: { viewCount: "50", likeCount: "2", commentCount: "1" } },
    ],
    1,
  );
  assert.deepEqual(
    fallback.map((p) => p.id),
    ["y"],
  );
  assert.equal(fallback[0].shares, null);
});

test("YouTube comment threads become inbox items", () => {
  const items = mapYoutubeCommentThreads(
    "youtube:UCme",
    [
      {
        id: "t1",
        snippet: {
          videoId: "v1",
          topLevelComment: {
            id: "c1",
            snippet: { authorDisplayName: "@fan", authorChannelId: { value: "UCfan" }, textOriginal: "Love it", publishedAt: "2026-12-20T10:00:00Z" },
          },
        },
        replies: {
          comments: [
            { id: "r2", snippet: { authorDisplayName: "@fan", authorChannelId: { value: "UCfan" }, textOriginal: "thanks!", publishedAt: "2026-12-20T12:00:00Z" } },
            { id: "r1", snippet: { authorDisplayName: "@me", authorChannelId: { value: "UCme" }, textOriginal: "Glad you do", publishedAt: "2026-12-20T11:00:00Z" } },
          ],
        },
      },
      {
        id: "t2",
        snippet: {
          videoId: "v2",
          topLevelComment: { id: "c2", snippet: { authorDisplayName: "@me", authorChannelId: { value: "UCme" }, textOriginal: "Pinned note", publishedAt: "2026-12-21T10:00:00Z" } },
        },
      },
      {
        id: "t3",
        snippet: {
          videoId: "v2",
          topLevelComment: { id: "c3", snippet: { authorDisplayName: "Old Name", textOriginal: "Newer", publishedAt: "2026-12-22T10:00:00Z" } },
        },
      },
    ],
    "UCme",
    { v1: "Repotting a monstera" },
  );
  assert.deepEqual(
    items.map((i) => i.id),
    ["youtube:c3", "youtube:c1"],
    "newest first, own comments skipped",
  );
  const first = items[1];
  assert.equal(first.replyTarget, "c1");
  assert.equal(first.accountId, "youtube:UCme");
  assert.equal(first.kind, "comment");
  assert.equal(first.authorHandle, "@fan");
  assert.equal(first.contextTitle, "Repotting a monstera");
  assert.equal(first.contextUrl, "https://www.youtube.com/watch?v=v1&lc=c1");
  assert.deepEqual(
    first.replies.map((r) => [r.text, r.fromUs]),
    [
      ["Glad you do", true],
      ["thanks!", false],
    ],
  );
  assert.equal(items[0].authorHandle, null);
  assert.equal(items[0].contextTitle, null);
});

/* --------------------------------------------------------------------- X */

test("X weighted length counts links as 23 and wide characters as 2", () => {
  assert.equal(xWeightedLength("hello"), 5);
  assert.equal(xWeightedLength("see https://example.com/a/very/long/path?with=query"), 4 + 23);
  assert.equal(xWeightedLength("two http://a.co http://b.co"), 4 + 23 + 1 + 23);
  assert.equal(xWeightedLength("日本"), 4);
  assert.equal(xWeightedLength("👍"), 2);
  assert.equal(xWeightedLength("👨‍👩‍👧"), 2, "a ZWJ family counts as one emoji");
  assert.equal(xWeightedLength("café"), 4);
  assert.equal(xWeightedLength("a".repeat(280)), 280);
});

test("X links and avatars", () => {
  assert.equal(xPostUrl("lumenandleaf", "123"), "https://x.com/lumenandleaf/status/123");
  assert.equal(xPostUrl("@lumenandleaf", "123"), "https://x.com/lumenandleaf/status/123");
  assert.equal(xPostUrl(null, "123"), "https://x.com/i/web/status/123");
  assert.equal(
    xAvatarUrl("https://pbs.twimg.com/profile_images/1/abc_normal.jpg"),
    "https://pbs.twimg.com/profile_images/1/abc_400x400.jpg",
  );
  assert.equal(xAvatarUrl(undefined), null);
});

const tweet = (id: string, created: string, m: Partial<Record<string, number>>): XTweet => ({
  id,
  text: `post ${id}`,
  created_at: created,
  public_metrics: {
    like_count: m.likes ?? 0,
    reply_count: m.replies ?? 0,
    retweet_count: m.reposts ?? 0,
    quote_count: m.quotes ?? 0,
    bookmark_count: m.bookmarks ?? 0,
    impression_count: m.views ?? 0,
  },
});

test("X daily metrics aggregate posts by day", () => {
  const metrics = aggregateXDaily({
    accountId: "x:42",
    tweets: [
      tweet("1", "2026-12-20T09:00:00.000Z", { likes: 10, replies: 2, reposts: 1, quotes: 1, bookmarks: 3, views: 500 }),
      tweet("2", "2026-12-20T18:00:00.000Z", { likes: 1, views: 100 }),
      tweet("3", "2026-12-22T08:00:00.000Z", { likes: 4, views: 50 }),
      tweet("old", "2026-12-01T08:00:00.000Z", { likes: 99 }),
    ],
    since: "2026-12-20",
    until: "2026-12-22",
    today: "2026-12-23",
    currentFollowers: 2600,
  });
  assert.deepEqual(
    metrics.map((m) => m.date),
    ["2026-12-20", "2026-12-21", "2026-12-22"],
  );
  const [d20, d21, d22] = metrics;
  assert.equal(d20.postsPublished, 2);
  assert.equal(d20.views, 600);
  assert.equal(d20.likes, 11);
  assert.equal(d20.comments, 2);
  assert.equal(d20.shares, 2);
  assert.equal(d20.engagements, 11 + 2 + 2 + 3);
  assert.equal(d21.postsPublished, 0);
  assert.equal(d20.followers, null);
  assert.equal(d22.followers, 2600, "followers only on the latest day");
  assert.equal(d22.reach, null);
  assert.ok(metrics.every((m) => m.accountId === "x:42"));

  const past = aggregateXDaily({ accountId: "x:42", tweets: [], since: "2026-11-01", until: "2026-11-02", today: "2026-12-23", currentFollowers: 2600 });
  assert.ok(past.every((m) => m.followers === null), "today's count isn't stamped on old days");
  assert.deepEqual(aggregateXDaily({ accountId: "x:42", tweets: [], since: "2026-12-25", until: "2026-12-30", today: "2026-12-23", currentFollowers: 1 }), []);
});

test("X top posts rank by interactions", () => {
  const top = rankXTopPosts(
    "x:42",
    [tweet("a", "2026-12-01T00:00:00Z", { likes: 1, views: 9000 }), tweet("b", "2026-12-02T00:00:00Z", { likes: 5, replies: 5 }), tweet("c", "2026-12-03T00:00:00Z", { likes: 2 })],
    "lumenandleaf",
    2,
  );
  assert.deepEqual(
    top.map((p) => p.id),
    ["b", "c"],
  );
  assert.equal(top[0].url, "https://x.com/lumenandleaf/status/b");
  assert.equal(top[0].comments, 5);
});

test("X mentions become inbox items", () => {
  const items = mapXMentions(
    "x:me",
    [
      { id: "11", text: "@lumenandleaf hi", created_at: "2026-12-20T10:00:00.000Z", author_id: "u1" },
      { id: "12", text: "@lumenandleaf me again", created_at: "2026-12-21T10:00:00.000Z", author_id: "u2" },
      { id: "13", text: "talking to myself", created_at: "2026-12-22T10:00:00.000Z", author_id: "me" },
    ],
    [
      { id: "u1", name: "Ada", username: "ada", profile_image_url: "https://pbs.twimg.com/a_normal.jpg" },
      { id: "u2", name: "Bo", username: "bo" },
    ],
    "me",
  );
  assert.deepEqual(
    items.map((i) => i.id),
    ["x:12", "x:11"],
  );
  assert.equal(items[1].authorName, "Ada");
  assert.equal(items[1].authorHandle, "ada");
  assert.equal(items[1].replyTarget, "11");
  assert.equal(items[1].kind, "mention");
  assert.equal(items[1].accountId, "x:me");
  assert.equal(items[1].contextUrl, "https://x.com/ada/status/11");
});
