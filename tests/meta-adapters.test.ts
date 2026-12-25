import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { MediaItem } from "../lib/types.ts";
import {
  FB_PAGE_METRICS,
  IG_STORY_BUSINESS_ONLY,
  absoluteFacebookUrl,
  chunkRange,
  cleanInstagramCode,
  cloudinaryJpegUrl,
  cloudinaryTransformUrl,
  conversationToInboxItem,
  countByDay,
  endTimeToDateKey,
  fbCommentToInboxItem,
  fbDailyMetrics,
  fbPostStatsByDay,
  fbPostToTopPost,
  fbStoryRequests,
  fbVideoUploadState,
  fillTrailingDays,
  firstUrl,
  followersOn,
  igCommentToInboxItem,
  igDailyMetric,
  igMediaToTopPost,
  indexInsights,
  insightNumber,
  instagramContainerParams,
  instagramVideoUrl,
  isInstagramBusiness,
  isNotBusinessError,
  isRuploadUrl,
  messagingErrorMessage,
  parseInstagramCodeResponse,
  planFacebookPublish,
  planInstagramPublish,
  rankTopPosts,
  selectPages,
  seriesByDay,
  sortInbox,
  toIso,
  totalValue,
  unixDayStart,
  walkBackFollowers,
  type RawConversation,
  type RawFbPost,
  type RawIgMedia,
  type RawInsight,
} from "../server/platforms/meta-mapping.ts";

const IG = "instagram:17841400000000001";
const FB = "facebook:100000000000001";

function media(type: "image" | "video", url: string, format: string | null = null): MediaItem {
  return { url, publicId: null, type, width: null, height: null, bytes: null, durationSec: null, format };
}

describe("timestamps and insight values", () => {
  it("normalizes Meta's +0000 offsets and unix times", () => {
    assert.equal(toIso("2026-12-20T10:15:30+0000"), "2026-12-20T10:15:30.000Z");
    assert.equal(toIso("2026-12-20T10:15:30+0530"), "2026-12-20T04:45:30.000Z");
    assert.equal(toIso(1_766_000_000), new Date(1_766_000_000_000).toISOString());
  });

  it("labels a daily value with the day that ends at end_time", () => {
    assert.equal(endTimeToDateKey("2026-12-21T08:00:00+0000"), "2026-12-20");
    assert.equal(endTimeToDateKey("2026-07-02T07:00:00+0000"), "2026-07-01");
    assert.equal(endTimeToDateKey(undefined), null);
  });

  it("reads numbers, sums count objects, rejects anything else", () => {
    assert.equal(insightNumber(12), 12);
    assert.equal(insightNumber("7"), 7);
    assert.equal(insightNumber({ like: 3, love: 2, wow: 1 }), 6);
    assert.equal(insightNumber({}), null);
    assert.equal(insightNumber(null), null);
    assert.equal(insightNumber([1, 2]), null);
  });

  it("takes total_value first and falls back to the first value", () => {
    assert.equal(totalValue({ name: "reach", total_value: { value: 224 } }), 224);
    assert.equal(totalValue({ name: "post_media_view", values: [{ value: 91 }] }), 91);
    assert.equal(totalValue({ name: "views" }), null);
    assert.equal(totalValue(undefined), null);
  });

  it("turns a time series into day -> value", () => {
    const entry: RawInsight = {
      name: "page_media_view",
      period: "day",
      values: [
        { value: 60, end_time: "2026-12-11T08:00:00+0000" },
        { value: 50, end_time: "2026-12-12T08:00:00+0000" },
        { value: "bad", end_time: "2026-12-13T08:00:00+0000" },
      ],
    };
    assert.deepEqual([...seriesByDay(entry)], [
      ["2026-12-10", 60],
      ["2026-12-11", 50],
    ]);
    assert.equal(indexInsights([entry]).get("page_media_view"), entry);
  });

  it("splits long ranges into 90-day chunks", () => {
    assert.deepEqual(chunkRange("2026-01-01", "2026-01-05", 90), [{ since: "2026-01-01", until: "2026-01-05" }]);
    const chunks = chunkRange("2026-01-01", "2026-06-30", 90);
    assert.equal(chunks.length, 3);
    assert.deepEqual(chunks[0], { since: "2026-01-01", until: "2026-03-31" });
    assert.deepEqual(chunks[1], { since: "2026-04-01", until: "2026-06-29" });
    assert.deepEqual(chunks[2], { since: "2026-06-30", until: "2026-06-30" });
  });

  it("gives UTC day starts in unix seconds", () => {
    assert.equal(unixDayStart("2026-12-20"), Date.UTC(2026, 11, 20) / 1000);
  });
});

describe("Instagram daily metrics", () => {
  it("maps a full day of total_value insights", () => {
    const day = igDailyMetric(
      IG,
      "2026-12-20",
      { views: 1200, reach: 800, total_interactions: 95, likes: 70, comments: 12, shares: 5, saves: 8 },
      { postsPublished: 1, followers: 1500 },
    );
    assert.deepEqual(day, {
      platform: "instagram",
      accountId: IG,
      date: "2026-12-20",
      followers: 1500,
      views: 1200,
      reach: 800,
      engagements: 95,
      likes: 70,
      comments: 12,
      shares: 5,
      postsPublished: 1,
    });
  });

  it("treats missing metrics as 0, reach as unknown, and sums engagements without total_interactions", () => {
    const day = igDailyMetric(IG, "2026-12-20", { views: null, likes: 4, comments: 2, saves: 1 }, { postsPublished: 0, followers: null });
    assert.equal(day.views, 0);
    assert.equal(day.reach, null);
    assert.equal(day.shares, 0);
    assert.equal(day.engagements, 7);
    assert.equal(day.followers, null);
  });

  it("counts posts per UTC day inside the range", () => {
    const counts = countByDay(
      ["2026-12-19T23:30:00+0000", "2026-12-20T01:00:00+0000", "2026-12-20T22:00:00+0000", "2026-12-25T10:00:00+0000", undefined],
      "2026-12-19",
      "2026-12-21",
    );
    assert.deepEqual([...counts], [
      ["2026-12-19", 1],
      ["2026-12-20", 2],
    ]);
  });

  it("walks followers back from today's total using daily new follows", () => {
    const follows = new Map([
      ["2026-12-20", 5],
      ["2026-12-19", 3],
    ]);
    const walked = walkBackFollowers(1000, "2026-12-20", follows, "2026-12-17");
    assert.deepEqual([...walked], [
      ["2026-12-20", 1000],
      ["2026-12-19", 995],
      ["2026-12-18", 992],
    ]);
    // 2026-12-18's change is unknown, so 2026-12-17 stays unknown.
    assert.equal(followersOn("2026-12-17", walked, 1000, "2026-12-20"), null);
    assert.equal(followersOn("2026-12-21", walked, 1000, "2026-12-20"), 1000);
    assert.equal(walkBackFollowers(null, "2026-12-20", follows, "2026-12-01").size, 0);
  });

  it("fills days the insights haven't reported yet with no change", () => {
    const filled = fillTrailingDays(new Map([["2026-12-18", 4]]), "2026-12-20");
    assert.deepEqual([...filled], [
      ["2026-12-18", 4],
      ["2026-12-19", 0],
      ["2026-12-20", 0],
    ]);
    assert.equal(fillTrailingDays(new Map(), "2026-12-20").size, 0);
  });
});

describe("Facebook daily metrics", () => {
  const posts: RawFbPost[] = [
    {
      id: "p1",
      created_time: "2026-12-19T09:00:00+0000",
      reactions: { summary: { total_count: 10 } },
      comments: { summary: { total_count: 3 } },
      shares: { count: 2 },
    },
    { id: "p2", created_time: "2026-12-19T18:00:00+0000", reactions: { summary: { total_count: 1 } } },
    { id: "p3", created_time: "2026-12-01T18:00:00+0000", reactions: { summary: { total_count: 99 } } },
  ];

  it("totals posts per day", () => {
    const stats = fbPostStatsByDay(posts, "2026-12-18", "2026-12-20");
    assert.deepEqual(stats.get("2026-12-19"), { count: 2, likes: 11, comments: 3, shares: 2 });
    assert.equal(stats.has("2026-12-01"), false);
  });

  it("maps Page insights with page_follows totals", () => {
    const series = new Map([
      [FB_PAGE_METRICS.views, new Map([["2026-12-18", 300], ["2026-12-19", 420]])],
      [FB_PAGE_METRICS.reach, new Map([["2026-12-18", 200], ["2026-12-19", 250]])],
      [FB_PAGE_METRICS.engagements, new Map([["2026-12-18", 9], ["2026-12-19", 31]])],
      [FB_PAGE_METRICS.followers, new Map([["2026-12-18", 640], ["2026-12-19", 642]])],
    ]);
    const days = fbDailyMetrics({
      accountId: FB,
      since: "2026-12-18",
      until: "2026-12-20",
      series,
      unsupported: new Set(),
      posts: fbPostStatsByDay(posts, "2026-12-18", "2026-12-20"),
      currentFollowers: 645,
      anchorDay: "2026-12-20",
    });
    assert.equal(days.length, 3);
    assert.deepEqual(days[1], {
      platform: "facebook",
      accountId: FB,
      date: "2026-12-19",
      followers: 642,
      views: 420,
      reach: 250,
      engagements: 31,
      likes: 11,
      comments: 3,
      shares: 2,
      postsPublished: 2,
    });
    // No insights yet for the newest day: current followers, zero views, unknown reach.
    assert.equal(days[2].followers, 645);
    assert.equal(days[2].views, 0);
    assert.equal(days[2].reach, null);
  });

  it("survives removed metrics: reach null, engagements from posts, followers walked back", () => {
    const series = new Map([
      [FB_PAGE_METRICS.views, new Map([["2026-12-19", 50]])],
      [FB_PAGE_METRICS.follows, new Map([["2026-12-19", 4], ["2026-12-20", 2]])],
      [FB_PAGE_METRICS.unfollows, new Map([["2026-12-20", 1]])],
    ]);
    const days = fbDailyMetrics({
      accountId: FB,
      since: "2026-12-18",
      until: "2026-12-20",
      series,
      unsupported: new Set([FB_PAGE_METRICS.reach, FB_PAGE_METRICS.engagements, FB_PAGE_METRICS.followers]),
      posts: fbPostStatsByDay(posts, "2026-12-18", "2026-12-20"),
      currentFollowers: 100,
      anchorDay: "2026-12-20",
    });
    assert.deepEqual(
      days.map((d) => d.followers),
      [95, 99, 100],
    );
    assert.ok(days.every((d) => d.reach === null));
    assert.equal(days[1].engagements, 11 + 3 + 2);
    assert.equal(days[0].views, 0);
  });
});

describe("top posts", () => {
  const igMedia: RawIgMedia[] = [
    {
      id: "m1",
      caption: "Sunset",
      media_type: "IMAGE",
      media_url: "https://cdn/m1.jpg",
      permalink: "https://www.instagram.com/p/m1/",
      timestamp: "2026-12-01T10:00:00+0000",
      like_count: 40,
      comments_count: 5,
    },
    {
      id: "m2",
      media_type: "VIDEO",
      media_url: "https://cdn/m2.mp4",
      thumbnail_url: "https://cdn/m2.jpg",
      timestamp: "2026-12-02T10:00:00+0000",
      comments_count: 2,
    },
  ];

  it("maps Instagram media, using the thumbnail for videos", () => {
    const [image, video] = igMedia.map((m) => igMediaToTopPost(IG, m));
    assert.equal(image.thumbnailUrl, "https://cdn/m1.jpg");
    assert.equal(image.url, "https://www.instagram.com/p/m1/");
    assert.equal(image.accountId, IG);
    assert.equal(video.thumbnailUrl, "https://cdn/m2.jpg");
    assert.equal(video.likes, 0); // like_count hidden
    assert.equal(video.text, "");
    assert.equal(video.shares, null);
    assert.equal(igMediaToTopPost(IG, igMedia[0], 900).views, 900);
  });

  it("maps Facebook posts with reaction/comment/share counts", () => {
    const post = fbPostToTopPost(FB, {
      id: "123_456",
      message: "Hello",
      created_time: "2026-12-03T10:00:00+0000",
      permalink_url: "https://www.facebook.com/123/posts/456",
      full_picture: "https://scontent/x.jpg",
      reactions: { summary: { total_count: 8 } },
      comments: { summary: { total_count: 2 } },
      shares: { count: 1 },
    });
    assert.deepEqual(post, {
      id: "123_456",
      platform: "facebook",
      accountId: FB,
      text: "Hello",
      url: "https://www.facebook.com/123/posts/456",
      thumbnailUrl: "https://scontent/x.jpg",
      publishedAt: "2026-12-03T10:00:00.000Z",
      views: null,
      likes: 8,
      comments: 2,
      shares: 1,
    });
  });

  it("ranks by likes + comments + shares, newest first on ties", () => {
    const posts = [
      igMediaToTopPost(IG, { id: "a", like_count: 1, comments_count: 1, timestamp: "2026-12-01T00:00:00+0000" }),
      igMediaToTopPost(IG, { id: "b", like_count: 10, comments_count: 0, timestamp: "2026-12-01T00:00:00+0000" }),
      igMediaToTopPost(IG, { id: "c", like_count: 2, comments_count: 0, timestamp: "2026-12-05T00:00:00+0000" }),
    ];
    assert.deepEqual(
      rankTopPosts(posts, 3).map((p) => p.id),
      ["b", "c", "a"],
    );
    assert.equal(rankTopPosts(posts, 1).length, 1);
  });
});

describe("inbox", () => {
  const self = { ids: ["17841400000000001"], usernames: ["lumenandleaf"] };
  const post: RawIgMedia = { id: "m1", caption: "New collection is live", permalink: "https://www.instagram.com/p/m1/" };

  it("maps an Instagram comment with its replies, marking ours", () => {
    const item = igCommentToInboxItem(
      IG,
      {
        id: "c1",
        text: "Love this!",
        timestamp: "2026-12-20T10:00:00+0000",
        username: "fan_1",
        from: { id: "999", username: "fan_1" },
        replies: {
          data: [
            { id: "r2", text: "Thank you!", timestamp: "2026-12-20T12:00:00+0000", username: "lumenandleaf" },
            { id: "r1", text: "Same", timestamp: "2026-12-20T11:00:00+0000", from: { id: "888", username: "fan_2" } },
          ],
        },
      },
      post,
      self,
    );
    assert.ok(item);
    assert.equal(item.id, "instagram:c1");
    assert.equal(item.accountId, IG);
    assert.equal(item.kind, "comment");
    assert.equal(item.authorName, "fan_1");
    assert.equal(item.authorHandle, "fan_1");
    assert.equal(item.replyTarget, "c1");
    assert.equal(item.contextTitle, "New collection is live");
    assert.equal(item.contextUrl, "https://www.instagram.com/p/m1/");
    assert.equal(item.read, false);
    assert.deepEqual(
      item.replies.map((r) => [r.authorName, r.fromUs]),
      [
        ["fan_2", false],
        ["lumenandleaf", true],
      ],
    );
  });

  it("skips our own Instagram comments", () => {
    assert.equal(igCommentToInboxItem(IG, { id: "c2", text: "pinned", from: { id: "17841400000000001" } }, post, self), null);
    assert.equal(igCommentToInboxItem(IG, { id: "c3", text: "pinned", username: "LumenAndLeaf" }, post, self), null);
  });

  it("maps a Facebook comment and skips the Page's own", () => {
    const fbPost: RawFbPost = { id: "100_1", message: "Opening hours", permalink_url: "https://www.facebook.com/100/posts/1" };
    const item = fbCommentToInboxItem(
      FB,
      {
        id: "1_2",
        message: "Open on Sunday?",
        created_time: "2026-12-20T09:00:00+0000",
        from: { id: "555", name: "Asha" },
        comments: { data: [{ id: "1_3", message: "Yes, 10-4", created_time: "2026-12-20T09:30:00+0000", from: { id: "100", name: "Page" } }] },
      },
      fbPost,
      "100",
    );
    assert.ok(item);
    assert.equal(item.id, "facebook:1_2");
    assert.equal(item.authorName, "Asha");
    assert.equal(item.replyTarget, "1_2");
    assert.equal(item.contextUrl, "https://www.facebook.com/100/posts/1");
    assert.equal(item.replies[0].fromUs, true);
    assert.equal(fbCommentToInboxItem(FB, { id: "1_4", from: { id: "100" } }, fbPost, "100"), null);
    assert.equal(fbCommentToInboxItem(FB, { id: "1_5", message: "hi" }, fbPost, "100")?.authorName, "Facebook user");
  });

  it("turns a conversation into its newest incoming message, with our later replies", () => {
    const conversation: RawConversation = {
      id: "t_1",
      participants: {
        data: [
          { id: "17841400000000001", username: "lumenandleaf" },
          { id: "IGSID_42", username: "buyer42" },
        ],
      },
      messages: {
        data: [
          { id: "m3", created_time: "2026-12-20T10:05:00+0000", message: "We do!", from: { id: "17841400000000001", username: "lumenandleaf" } },
          { id: "m2", created_time: "2026-12-20T10:00:00+0000", message: "Do you ship to Pune?", from: { id: "IGSID_42", username: "buyer42" } },
          { id: "m1", created_time: "2026-12-19T10:00:00+0000", message: "Hi", from: { id: "IGSID_42", username: "buyer42" } },
        ],
      },
    };
    const item = conversationToInboxItem(IG, "instagram", conversation, self);
    assert.ok(item);
    assert.equal(item.id, "instagram:m2");
    assert.equal(item.kind, "message");
    assert.equal(item.text, "Do you ship to Pune?");
    assert.equal(item.authorHandle, "buyer42");
    assert.equal(item.replyTarget, "IGSID_42");
    assert.deepEqual(
      item.replies.map((r) => [r.text, r.fromUs]),
      [["We do!", true]],
    );
  });

  it("uses Messenger participant names and ignores conversations with only our messages", () => {
    const messenger = conversationToInboxItem(
      FB,
      "facebook",
      {
        id: "t_2",
        participants: { data: [{ id: "PSID_7", name: "Ravi K" }, { id: "100", name: "Page" }] },
        messages: { data: [{ id: "mid.1", created_time: "2026-12-20T08:00:00+0000", from: { id: "PSID_7", name: "Ravi K" } }] },
      },
      { ids: ["100"], usernames: [] },
    );
    assert.equal(messenger?.authorName, "Ravi K");
    assert.equal(messenger?.text, "(attachment)");
    assert.equal(messenger?.replyTarget, "PSID_7");
    assert.equal(
      conversationToInboxItem(FB, "facebook", { id: "t_3", messages: { data: [{ id: "x", from: { id: "100" } }] } }, { ids: ["100"], usernames: [] }),
      null,
    );
  });

  it("sorts newest first and drops duplicates", () => {
    const a = conversationToInboxItem(IG, "instagram", { id: "t", messages: { data: [{ id: "1", created_time: "2026-12-01T00:00:00+0000", from: { id: "u" } }] } }, self);
    const b = conversationToInboxItem(IG, "instagram", { id: "t", messages: { data: [{ id: "2", created_time: "2026-12-02T00:00:00+0000", from: { id: "u" } }] } }, self);
    assert.ok(a && b);
    assert.deepEqual(
      sortInbox([a, b, a]).map((i) => i.id),
      ["instagram:2", "instagram:1"],
    );
  });

  it("explains the 24-hour messaging window", () => {
    assert.match(messagingErrorMessage("instagram", "(#10) This message is sent outside of allowed window."), /within 24 hours/);
    assert.match(messagingErrorMessage("facebook", "(#100) Invalid parameter"), /^Couldn't send the Facebook message/);
  });
});

describe("Cloudinary URLs", () => {
  const png = "https://res.cloudinary.com/demo/image/upload/v1712345678/social-media-handler/photo.png";

  it("asks Cloudinary for a JPEG and fixes the extension", () => {
    assert.equal(
      cloudinaryJpegUrl(png),
      "https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto/v1712345678/social-media-handler/photo.jpg",
    );
  });

  it("is idempotent and leaves other URLs alone", () => {
    assert.equal(cloudinaryJpegUrl(cloudinaryJpegUrl(png)), cloudinaryJpegUrl(png));
    assert.equal(cloudinaryJpegUrl("https://example.com/upload/photo.png"), "https://example.com/upload/photo.png");
    assert.equal(cloudinaryJpegUrl("not a url"), "not a url");
    const video = "https://res.cloudinary.com/demo/video/upload/v1/clip.mp4";
    assert.equal(cloudinaryJpegUrl(video), video);
  });

  it("inserts any transformation after /upload/", () => {
    assert.equal(
      cloudinaryTransformUrl("https://res.cloudinary.com/demo/video/upload/v1/clip.webm", "f_mp4", "video"),
      "https://res.cloudinary.com/demo/video/upload/f_mp4/v1/clip.webm",
    );
  });

  it("converts non-MP4 Cloudinary video for Instagram", () => {
    assert.equal(
      instagramVideoUrl(media("video", "https://res.cloudinary.com/demo/video/upload/v1/clip.webm", "webm")),
      "https://res.cloudinary.com/demo/video/upload/f_mp4/v1/clip.mp4",
    );
    const mp4 = "https://res.cloudinary.com/demo/video/upload/v1/clip.mp4";
    assert.equal(instagramVideoUrl(media("video", mp4, "mp4")), mp4);
  });
});

describe("publish planning", () => {
  const img = (n: number) => media("image", `https://res.cloudinary.com/demo/image/upload/v1/p${n}.png`, "png");
  const vid = media("video", "https://res.cloudinary.com/demo/video/upload/v1/clip.mp4", "mp4");

  it("plans a single Instagram image as JPEG", () => {
    assert.deepEqual(planInstagramPublish(" Hello ", [img(1)]), {
      kind: "image",
      caption: "Hello",
      imageUrl: "https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto/v1/p1.jpg",
    });
  });

  it("plans a single Instagram video as a reel", () => {
    assert.deepEqual(planInstagramPublish("Clip", [vid]), { kind: "reel", caption: "Clip", videoUrl: vid.url });
  });

  it("plans 2-10 Instagram items as a carousel", () => {
    const plan = planInstagramPublish("Set", [img(1), vid, img(2)]);
    assert.equal(plan.kind, "carousel");
    assert.ok(plan.kind === "carousel");
    assert.deepEqual(
      plan.children.map((c) => c.type),
      ["image", "video", "image"],
    );
    assert.ok(plan.children[0].url.endsWith("/f_jpg,q_auto/v1/p1.jpg"));
  });

  it("refuses what Instagram can't post", () => {
    assert.throws(() => planInstagramPublish("Just words", []), /at least one photo or video/);
    assert.throws(() => planInstagramPublish("Too many", Array.from({ length: 11 }, (_, i) => img(i))), /at most 10/);
    assert.throws(() => planInstagramPublish("x".repeat(2201), [img(1)]), /2200/);
  });

  it("plans Facebook text, photo, photos and video posts", () => {
    assert.deepEqual(planFacebookPublish("Read this: https://example.com/a?b=1.", []), {
      kind: "text",
      message: "Read this: https://example.com/a?b=1.",
      link: "https://example.com/a?b=1",
    });
    assert.deepEqual(planFacebookPublish("No link", []), { kind: "text", message: "No link", link: null });
    assert.deepEqual(planFacebookPublish("One", [img(1)]), { kind: "photo", caption: "One", url: img(1).url });
    assert.deepEqual(planFacebookPublish("Two", [img(1), img(2)]), { kind: "photos", message: "Two", urls: [img(1).url, img(2).url] });
    assert.deepEqual(planFacebookPublish("Watch", [vid]), { kind: "video", description: "Watch", url: vid.url });
  });

  it("refuses what Facebook can't post", () => {
    assert.throws(() => planFacebookPublish("   ", []), /needs text/);
    assert.throws(() => planFacebookPublish("Mixed", [img(1), vid]), /not both/);
    assert.throws(() => planFacebookPublish("Two videos", [vid, vid]), /only one video/);
  });

  it("keeps today's plans when no format is given (posts saved before formats existed)", () => {
    assert.deepEqual(planInstagramPublish("Clip", [vid]), planInstagramPublish("Clip", [vid], "post"));
    assert.deepEqual(planInstagramPublish("Set", [img(1), img(2)]), planInstagramPublish("Set", [img(1), img(2)], "post"));
    assert.deepEqual(planFacebookPublish("One", [img(1)]), planFacebookPublish("One", [img(1)], "post"));
    // The container requests are the ones the adapter sent before.
    assert.deepEqual(instagramContainerParams({ kind: "image", caption: "", imageUrl: "u" }), { image_url: "u", caption: undefined });
    assert.deepEqual(instagramContainerParams({ kind: "reel", caption: "Clip", videoUrl: "v" }), {
      media_type: "REELS",
      video_url: "v",
      caption: "Clip",
      share_to_feed: true,
    });
  });

  it("plans an explicit Instagram Reel from exactly one video", () => {
    assert.deepEqual(planInstagramPublish(" Clip ", [vid], "reel"), { kind: "reel", caption: "Clip", videoUrl: vid.url });
    assert.throws(() => planInstagramPublish("Photo", [img(1)], "reel"), /Instagram Reel takes a video, not a photo/);
    assert.throws(() => planInstagramPublish("Two", [vid, vid], "reel"), /exactly one video/);
    assert.throws(() => planInstagramPublish("x".repeat(2201), [vid], "reel"), /2200/);
  });

  it("plans Instagram Stories without a caption, images as JPEG", () => {
    const photo = planInstagramPublish("Ignored text", [img(1)], "story");
    assert.deepEqual(photo, {
      kind: "story",
      mediaType: "image",
      url: "https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto/v1/p1.jpg",
    });
    assert.ok(photo.kind === "story");
    assert.deepEqual(instagramContainerParams(photo), {
      media_type: "STORIES",
      image_url: "https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto/v1/p1.jpg",
    });

    const mov = media("video", "https://res.cloudinary.com/demo/video/upload/v1/clip.webm", "webm");
    const clip = planInstagramPublish("", [mov], "story");
    assert.ok(clip.kind === "story");
    assert.deepEqual(instagramContainerParams(clip), {
      media_type: "STORIES",
      video_url: "https://res.cloudinary.com/demo/video/upload/f_mp4/v1/clip.mp4",
    });
    // A caption longer than Instagram's limit doesn't matter: Stories don't send it.
    assert.equal(planInstagramPublish("x".repeat(5000), [img(1)], "story").kind, "story");
  });

  it("refuses Instagram Stories Instagram can't take", () => {
    assert.throws(() => planInstagramPublish("", [], "story"), /Instagram Story needs one photo or one video/);
    assert.throws(() => planInstagramPublish("", [img(1), img(2)], "story"), /exactly one photo or one video/);
    const long = { ...vid, durationSec: 75 };
    assert.throws(() => planInstagramPublish("", [long], "story"), /up to 60 seconds; this one is 75 seconds/);
  });

  it("knows which Instagram accounts can publish Stories", () => {
    assert.equal(isInstagramBusiness("BUSINESS"), true);
    assert.equal(isInstagramBusiness("Business"), true);
    assert.equal(isInstagramBusiness("MEDIA_CREATOR"), false);
    assert.equal(isInstagramBusiness("Media_Creator"), false);
    assert.equal(isInstagramBusiness(undefined), null);
    assert.equal(isInstagramBusiness("SOMETHING_NEW"), null);
    assert.equal(isNotBusinessError("(#10) The user is not an Instagram Business"), true);
    assert.equal(isNotBusinessError("Invalid parameter"), false);
    assert.match(IG_STORY_BUSINESS_ONLY, /^Instagram only lets business accounts publish Stories through its API\./);
  });

  it("plans Facebook photo and video stories", () => {
    assert.deepEqual(planFacebookPublish("Ignored", [img(1)], "story"), {
      kind: "photo-story",
      url: "https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto/v1/p1.jpg",
    });
    assert.deepEqual(planFacebookPublish("", [{ ...vid, durationSec: 60 }], "story"), { kind: "video-story", url: vid.url });
    assert.throws(() => planFacebookPublish("", [{ ...vid, durationSec: 61 }], "story"), /Facebook Story videos can be up to 60 seconds/);
    assert.throws(() => planFacebookPublish("", [img(1), vid], "story"), /exactly one photo or one video/);
    assert.throws(() => planFacebookPublish("Words only", [], "story"), /Facebook Story needs one photo or one video/);
  });

  it("builds the Page Stories API requests", () => {
    assert.deepEqual(fbStoryRequests.photoUpload("https://cdn/p.jpg"), { url: "https://cdn/p.jpg", published: false });
    assert.deepEqual(fbStoryRequests.photoStory("123"), { photo_id: "123" });
    assert.deepEqual(fbStoryRequests.videoStart(), { upload_phase: "start" });
    assert.deepEqual(fbStoryRequests.hostedUploadHeaders("tok", "https://cdn/v.mp4"), { Authorization: "OAuth tok", file_url: "https://cdn/v.mp4" });
    assert.deepEqual(fbStoryRequests.videoFinish("987"), { upload_phase: "finish", video_id: "987" });
  });

  it("only sends the Page token to Meta's upload host", () => {
    assert.equal(isRuploadUrl("https://rupload.facebook.com/video-upload/v26.0/987"), true);
    assert.equal(isRuploadUrl("http://rupload.facebook.com/video-upload/v26.0/987"), false);
    assert.equal(isRuploadUrl("https://rupload.facebook.com.evil.example/x"), false);
    assert.equal(isRuploadUrl("https://evil.example/rupload.facebook.com"), false);
    assert.equal(isRuploadUrl(undefined), false);
  });

  it("reads where a story video upload stands", () => {
    assert.deepEqual(fbVideoUploadState({ status: { video_status: "upload_complete", uploading_phase: { status: "complete" } } }), {
      state: "uploaded",
      error: null,
    });
    assert.deepEqual(fbVideoUploadState({ status: { video_status: "uploading", uploading_phase: { status: "in_progress" } } }), {
      state: "pending",
      error: null,
    });
    assert.deepEqual(fbVideoUploadState(null), { state: "pending", error: null });
    assert.deepEqual(
      fbVideoUploadState({ status: { video_status: "error", processing_phase: { status: "error", error: { message: "Unsupported codec" } } } }),
      { state: "error", error: "Unsupported codec" },
    );
    assert.deepEqual(fbVideoUploadState({ status: { video_status: "expired" } }), { state: "error", error: "the upload expired" });
  });

  it("finds links and absolutizes permalinks", () => {
    assert.equal(firstUrl("see (https://x.com/a)"), "https://x.com/a");
    assert.equal(firstUrl("none"), null);
    assert.equal(absoluteFacebookUrl("/lumen/videos/123/"), "https://www.facebook.com/lumen/videos/123/");
    assert.equal(absoluteFacebookUrl("https://www.facebook.com/1"), "https://www.facebook.com/1");
    assert.equal(absoluteFacebookUrl(undefined), null);
  });
});

describe("connect helpers", () => {
  const pages = [
    { id: "1", name: "Shop", access_token: "tok-1" },
    { id: "2", name: "Blog", access_token: "tok-2" },
    { id: "3", name: "No token" },
  ];

  it("connects every Page that came with a token", () => {
    assert.deepEqual(
      selectPages(pages).map((p) => p.id),
      ["1", "2"],
    );
  });

  it("keeps only FACEBOOK_PAGE_ID when set", () => {
    assert.deepEqual(
      selectPages(pages, "2").map((p) => p.id),
      ["2"],
    );
    assert.throws(() => selectPages(pages, "9"), /FACEBOOK_PAGE_ID \(9\)/);
  });

  it("explains when no Page was granted", () => {
    assert.throws(() => selectPages([]), /No Facebook Page was shared/);
    assert.throws(() => selectPages([{ id: "3" }]), /didn't return a Page token/);
  });

  it("reads both shapes of Instagram's code exchange response", () => {
    assert.deepEqual(parseInstagramCodeResponse({ data: [{ access_token: "a", user_id: "1", permissions: "x,y" }] }), {
      accessToken: "a",
      permissions: ["x", "y"],
    });
    assert.deepEqual(parseInstagramCodeResponse({ access_token: "b", permissions: ["z"] }), { accessToken: "b", permissions: ["z"] });
    assert.equal(parseInstagramCodeResponse({ error_message: "nope" }), null);
    assert.equal(parseInstagramCodeResponse(null), null);
  });

  it("strips the #_ Instagram appends to the code", () => {
    assert.equal(cleanInstagramCode("AQBx123#_"), "AQBx123");
    assert.equal(cleanInstagramCode("AQBx123"), "AQBx123");
  });
});
