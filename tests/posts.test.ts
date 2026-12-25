import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { countChars } from "../lib/platforms/meta.ts";
import {
  gridRange,
  groupPostsByDay,
  localDayKey,
  localInputToIso,
  monthGrid,
  moveToDay,
  parseDayParam,
  parseMonthParam,
  shiftMonth,
  toLocalInputValue,
} from "../lib/posts/calendar.ts";
import { demoPost, demoPosts, isDemoMediaUrl } from "../server/demo/posts.ts";
import { pendingTargets, platformOfAccountId, platformsOfAccounts, postTargets } from "../lib/posts/targets.ts";
import { effectiveText, postNotes, validatePost, type DraftInput, type ValidationIssue } from "../lib/posts/validate.ts";
import { describeSeconds, formatMediaProblems, formatOf, formatsFor, specialFormats, supportsFormat } from "../lib/posts/formats.ts";
import { checkMediaFile, mediaKindOf } from "../lib/media/limits.ts";
import {
  isDeliveryUrlInFolder,
  isPublicIdInFolder,
  isWorkspaceMediaItem,
  publicIdOfDeliveryUrl,
  workspaceMediaFolder,
} from "../lib/media/ownership.ts";
import { DEMO_ACCOUNT_LIST, demoAccountById } from "../server/demo/workspace.ts";
import type { MediaItem, Post } from "../lib/types.ts";

const NOW = new Date("2026-03-10T12:00:00Z");

function draft(partial: Partial<DraftInput>): DraftInput {
  return { text: "Hello plants", platforms: [], overrides: {}, media: [], scheduledAt: null, ...partial };
}

const image = { type: "image" } as const;
const video = { type: "video" } as const;

function messages(issues: ValidationIssue[]): string[] {
  return issues.map((i) => i.message);
}

function has(issues: ValidationIssue[], platform: ValidationIssue["platform"], field: ValidationIssue["field"]): boolean {
  return issues.some((i) => i.platform === platform && i.field === field);
}

describe("validatePost", () => {
  test("a plain text post to Facebook and X is fine", () => {
    assert.deepEqual(validatePost(draft({ platforms: ["facebook", "x"] }), { intent: "publish", now: NOW }), []);
  });

  test("needs at least one account to publish, but a draft doesn't", () => {
    assert.ok(has(validatePost(draft({}), { intent: "publish", now: NOW }), null, "platforms"));
    assert.deepEqual(validatePost(draft({}), { intent: "draft", now: NOW }), []);
  });

  test("a draft needs something to save", () => {
    const issues = validatePost(draft({ text: "   " }), { intent: "draft", now: NOW });
    assert.equal(issues.length, 1);
    assert.equal(issues[0].field, "text");
    // A custom per-platform text counts as content.
    assert.deepEqual(validatePost(draft({ text: "", overrides: { x: { text: "Only on X" } } }), { intent: "draft", now: NOW }), []);
  });

  test("text is required unless there is media", () => {
    assert.ok(has(validatePost(draft({ text: "", platforms: ["facebook"] }), { intent: "publish", now: NOW }), "facebook", "text"));
    assert.deepEqual(validatePost(draft({ text: "", platforms: ["facebook"], media: [image] }), { intent: "publish", now: NOW }), []);
  });

  test("X: 280 characters, and every link counts as 23", () => {
    assert.deepEqual(validatePost(draft({ text: "a".repeat(280), platforms: ["x"] }), { intent: "publish", now: NOW }), []);
    assert.ok(has(validatePost(draft({ text: "a".repeat(281), platforms: ["x"] }), { intent: "publish", now: NOW }), "x", "text"));

    const longUrl = `https://lumenandleaf.example/${"p".repeat(200)}`;
    assert.equal(countChars("x", `Read ${longUrl}`), 5 + 23);
    const text = `${"a".repeat(250)} ${longUrl}`; // 251 + 23 = 274 on X, but 400+ elsewhere
    assert.deepEqual(validatePost(draft({ text, platforms: ["x"] }), { intent: "publish", now: NOW }), []);
  });

  test("the over-limit message says by how much", () => {
    const issues = validatePost(draft({ text: "a".repeat(290), platforms: ["x"] }), { intent: "publish", now: NOW });
    assert.match(messages(issues).join(" "), /10 characters over/);
  });

  test("a per-platform override replaces the shared text for that platform only", () => {
    const d = draft({ text: "a".repeat(400), platforms: ["x", "facebook"], overrides: { x: { text: "Short for X" } } });
    assert.equal(effectiveText(d, "x"), "Short for X");
    assert.equal(effectiveText(d, "facebook"), "a".repeat(400));
    assert.deepEqual(validatePost(d, { intent: "publish", now: NOW }), []);
    // A blank override falls back to the shared text.
    assert.equal(effectiveText(draft({ text: "shared", overrides: { x: { text: "  " } } }), "x"), "shared");
  });

  test("Instagram needs at least one image or video", () => {
    assert.ok(has(validatePost(draft({ platforms: ["instagram"] }), { intent: "publish", now: NOW }), "instagram", "media"));
    assert.deepEqual(validatePost(draft({ platforms: ["instagram"], media: [image] }), { intent: "publish", now: NOW }), []);
    assert.deepEqual(validatePost(draft({ platforms: ["instagram"], media: [video] }), { intent: "publish", now: NOW }), []);
  });

  test("Instagram caps captions at 2,200 and carousels at 10 items", () => {
    assert.ok(has(validatePost(draft({ text: "a".repeat(2201), platforms: ["instagram"], media: [image] }), { intent: "publish", now: NOW }), "instagram", "text"));
    const eleven = Array.from({ length: 11 }, () => image);
    assert.ok(has(validatePost(draft({ platforms: ["instagram"], media: eleven }), { intent: "publish", now: NOW }), "instagram", "media"));
  });

  test("YouTube needs exactly one video and a title of at most 100 characters", () => {
    const yt = (partial: Partial<DraftInput>) => validatePost(draft({ platforms: ["youtube"], ...partial }), { intent: "publish", now: NOW });

    assert.ok(has(yt({ media: [], overrides: { youtube: { title: "Tour" } } }), "youtube", "media"));
    assert.ok(has(yt({ media: [image], overrides: { youtube: { title: "Tour" } } }), "youtube", "media"));
    assert.ok(has(yt({ media: [video, video], overrides: { youtube: { title: "Tour" } } }), "youtube", "media"));
    assert.ok(has(yt({ media: [video] }), "youtube", "title"));
    assert.ok(has(yt({ media: [video], overrides: { youtube: { title: "t".repeat(101) } } }), "youtube", "title"));
    assert.deepEqual(yt({ media: [video], overrides: { youtube: { title: "t".repeat(100) } } }), []);
  });

  test("X takes no video and up to 4 images", () => {
    assert.ok(has(validatePost(draft({ platforms: ["x"], media: [video] }), { intent: "publish", now: NOW }), "x", "media"));
    assert.deepEqual(validatePost(draft({ platforms: ["x"], media: [image, image, image, image] }), { intent: "publish", now: NOW }), []);
    assert.ok(has(validatePost(draft({ platforms: ["x"], media: [image, image, image, image, image] }), { intent: "publish", now: NOW }), "x", "media"));
  });

  test("Facebook can't mix photos and a video", () => {
    assert.ok(has(validatePost(draft({ platforms: ["facebook"], media: [image, video] }), { intent: "publish", now: NOW }), "facebook", "media"));
  });

  test("scheduling needs a time at least a minute ahead and within a year", () => {
    const d = (scheduledAt: string | null) => validatePost(draft({ platforms: ["facebook"], scheduledAt }), { intent: "schedule", now: NOW });
    assert.ok(has(d(null), null, "scheduledAt"));
    assert.ok(has(d("not a date"), null, "scheduledAt"));
    assert.ok(has(d("2026-03-10T11:00:00Z"), null, "scheduledAt"));
    assert.ok(has(d("2026-03-10T12:00:30Z"), null, "scheduledAt"));
    assert.deepEqual(d("2026-03-10T12:05:00Z"), []);
    assert.ok(has(d("2027-06-01T12:00:00Z"), null, "scheduledAt"));
    // Publishing now ignores the time.
    assert.deepEqual(validatePost(draft({ platforms: ["facebook"], scheduledAt: "2020-01-01T00:00:00Z" }), { intent: "publish", now: NOW }), []);
  });
});

describe("formats", () => {
  const vertical = (durationSec: number) => ({ type: "video" as const, width: 1080, height: 1920, durationSec });
  const landscape = (durationSec: number) => ({ type: "video" as const, width: 1920, height: 1080, durationSec });
  const photo = { type: "image" as const, width: 1080, height: 1920, durationSec: null };
  const publish = (partial: Partial<DraftInput>) => validatePost(draft(partial), { intent: "publish", now: NOW });

  test("each platform offers its own formats, default first", () => {
    assert.deepEqual(
      formatsFor("instagram").map((r) => r.label),
      ["Feed", "Reel", "Story"],
    );
    assert.deepEqual(
      formatsFor("facebook").map((r) => r.label),
      ["Post", "Story"],
    );
    assert.deepEqual(
      formatsFor("youtube").map((r) => r.label),
      ["Video", "Short"],
    );
    assert.deepEqual(
      formatsFor("x").map((r) => r.label),
      ["Post"],
    );
    assert.equal(supportsFormat("x", "story"), false);
    assert.equal(supportsFormat("youtube", "short"), true);
  });

  test("a post saved before formats existed is a regular post everywhere", () => {
    assert.equal(formatOf({}, "instagram"), "post");
    assert.equal(formatOf(undefined, "youtube"), "post");
    assert.equal(formatOf({ instagram: { text: "hi" } }, "instagram"), "post");
    // Unknown or unsupported values fall back too.
    assert.equal(formatOf({ x: { format: "story" } }, "x"), "post");
    assert.equal(formatOf({ instagram: { format: "nonsense" as never } }, "instagram"), "post");
    assert.deepEqual(specialFormats({ platforms: ["instagram", "x"], overrides: { x: { format: "story" } } }), []);

    // Same results as before for posts without a format.
    assert.deepEqual(publish({ platforms: ["instagram"], media: [video] }), []);
    assert.deepEqual(publish({ platforms: ["instagram"], media: [image, video, image] }), []);
    assert.ok(has(publish({ platforms: ["facebook"], media: [image, video] }), "facebook", "media"));
    assert.deepEqual(publish({ platforms: ["youtube"], media: [landscape(600)], overrides: { youtube: { title: "Tour" } } }), []);
    assert.deepEqual(postNotes(draft({ platforms: ["instagram", "facebook"], media: [image] })), []);
  });

  test("a Story takes exactly one photo or video", () => {
    const story = { instagram: { format: "story" as const } };
    assert.deepEqual(publish({ platforms: ["instagram"], overrides: story, media: [photo] }), []);
    assert.deepEqual(publish({ platforms: ["instagram"], overrides: story, media: [vertical(15)] }), []);
    assert.deepEqual(messages(publish({ platforms: ["instagram"], overrides: story, media: [] })), ["Instagram Story needs one photo or one video."]);
    assert.deepEqual(messages(publish({ platforms: ["instagram"], overrides: story, media: [photo, photo] })), [
      "Instagram Story takes exactly one photo or one video; this post has 2 media items.",
    ]);
    // No "can't mix" or carousel messages on top: the Story's own rule says it.
    assert.equal(publish({ platforms: ["facebook"], overrides: { facebook: { format: "story" } }, media: [image, video] }).length, 1);
  });

  test("Story text isn't shown: a note, not an error, and no text limit", () => {
    const overrides = { instagram: { format: "story" as const } };
    const long = "a".repeat(3000);
    assert.deepEqual(publish({ text: long, platforms: ["instagram"], overrides, media: [photo] }), []);
    assert.deepEqual(publish({ text: "", platforms: ["instagram"], overrides, media: [photo] }), []);
    const notes = postNotes(draft({ text: "Hello", platforms: ["instagram"], overrides, media: [photo] }));
    assert.deepEqual(messages(notes), ["Instagram Story has no caption, so the text isn't posted to Instagram."]);
    assert.equal(notes[0].platform, "instagram");
    assert.deepEqual(postNotes(draft({ text: "  ", platforms: ["instagram"], overrides, media: [photo] })), []);
  });

  test("other formats in the same post still need their text", () => {
    const overrides = { instagram: { format: "story" as const } };
    // X has no media here, so it needs the text; the Story doesn't.
    const issues = publish({ text: "", platforms: ["instagram", "x"], overrides, media: [] });
    assert.ok(has(issues, "x", "text"));
    assert.ok(has(issues, "instagram", "media"));
    assert.ok(!has(issues, "instagram", "text"));
    // X's 280-character limit still applies when the Instagram Story ignores the text.
    assert.ok(has(publish({ text: "a".repeat(281), platforms: ["instagram", "x"], overrides, media: [photo] }), "x", "text"));
  });

  test("Story videos: 3 to 60 seconds on Instagram and Facebook", () => {
    for (const platform of ["instagram", "facebook"] as const) {
      const overrides = { [platform]: { format: "story" as const } };
      assert.deepEqual(publish({ platforms: [platform], overrides, media: [vertical(60)] }), [], platform);
      const name = platform === "instagram" ? "Instagram" : "Facebook";
      assert.deepEqual(messages(publish({ platforms: [platform], overrides, media: [vertical(61.5)] })), [
        `${name} Story videos can be up to 60 seconds; this one is 61.5 seconds.`,
      ]);
      assert.deepEqual(messages(publish({ platforms: [platform], overrides, media: [vertical(2)] })), [
        `${name} Story videos must be at least 3 seconds; this one is 2 seconds.`,
      ]);
    }
  });

  test("a Reel is one video of 3 seconds to 15 minutes", () => {
    const overrides = { instagram: { format: "reel" as const } };
    assert.deepEqual(publish({ platforms: ["instagram"], overrides, media: [vertical(45)] }), []);
    assert.deepEqual(messages(publish({ platforms: ["instagram"], overrides, media: [photo] })), ["Instagram Reel takes a video, not a photo."]);
    assert.deepEqual(messages(publish({ platforms: ["instagram"], overrides, media: [vertical(30), vertical(30)] })), [
      "Instagram Reel takes exactly one video; this post has 2 media items.",
    ]);
    assert.deepEqual(messages(publish({ platforms: ["instagram"], overrides, media: [vertical(901)] })), [
      "Instagram Reel videos can be up to 15 minutes; this one is 15 min 1 s.",
    ]);
  });

  test("a Short is vertical or square and up to 3 minutes, when the upload says so", () => {
    const yt = (media: DraftInput["media"]) =>
      publish({ platforms: ["youtube"], overrides: { youtube: { title: "Repot", format: "short" } }, media });
    assert.deepEqual(yt([vertical(180)]), []);
    assert.deepEqual(yt([{ type: "video", width: 1080, height: 1080, durationSec: 30 }]), []);
    assert.deepEqual(messages(yt([vertical(181)])), ["YouTube Short videos can be up to 3 minutes; this one is 3 min 1 s."]);
    assert.deepEqual(messages(yt([landscape(30)])), [
      "YouTube Shorts must be vertical or square; this video is 1920×1080 (landscape). Use a 9:16 or 1:1 video, or post it as a regular video.",
    ]);
    // Unknown size and length: no error, a note instead.
    assert.deepEqual(yt([video]), []);
    const notes = postNotes(draft({ platforms: ["youtube"], overrides: { youtube: { format: "short" } }, media: [video] }));
    assert.deepEqual(messages(notes), [
      "Couldn't read this video's length and shape. YouTube Short videos must be vertical or square and up to 3 minutes long.",
    ]);
    // The title is still required.
    assert.ok(has(publish({ platforms: ["youtube"], overrides: { youtube: { format: "short" } }, media: [vertical(30)] }), "youtube", "title"));
  });

  test("format checks only apply to the platform that uses the format", () => {
    const overrides = { instagram: { format: "story" as const } };
    // Facebook posts the two photos as usual; only the Instagram Story is limited to one item.
    const issues = publish({ platforms: ["instagram", "facebook"], overrides, media: [photo, photo] });
    assert.ok(has(issues, "instagram", "media"));
    assert.ok(!has(issues, "facebook", "media"));
    assert.deepEqual(formatMediaProblems("instagram", "post", [photo, photo]), []);
  });

  test("durations read naturally", () => {
    assert.equal(describeSeconds(1), "1 second");
    assert.equal(describeSeconds(45), "45 seconds");
    assert.equal(describeSeconds(60.04), "60 seconds");
    assert.equal(describeSeconds(180), "3 minutes");
    assert.equal(describeSeconds(200), "3 min 20 s");
  });
});

describe("media limits", () => {
  test("accepts images and videos within size, refuses the rest", () => {
    assert.equal(mediaKindOf("image/png"), "image");
    assert.equal(mediaKindOf("video/quicktime"), "video");
    assert.equal(mediaKindOf("image/gif"), null);
    assert.equal(checkMediaFile({ name: "a.jpg", type: "image/jpeg", size: 1_000_000 }), null);
    assert.match(checkMediaFile({ name: "big.jpg", type: "image/jpeg", size: 11 * 1024 * 1024 }) ?? "", /up to 10 MB/);
    assert.match(checkMediaFile({ name: "doc.pdf", type: "application/pdf", size: 10 }) ?? "", /JPG/);
  });
});

describe("media ownership", () => {
  const WS_A = "0b6f9a8e-1111-4c1a-9d2e-aaaaaaaaaaaa";
  const WS_B = "0b6f9a8e-2222-4c1a-9d2e-bbbbbbbbbbbb";
  const folderA = workspaceMediaFolder("social-media-handler", WS_A);
  const folderB = workspaceMediaFolder("social-media-handler", WS_B);
  const a = { cloudName: "demo-cloud", folder: folderA };
  const url = (type: "image" | "video", publicId: string, ext: string) =>
    `https://res.cloudinary.com/demo-cloud/${type}/upload/v1712345678/${publicId}.${ext}`;

  test("each workspace uploads into its own folder", () => {
    assert.equal(folderA, `social-media-handler/${WS_A}`);
    assert.equal(workspaceMediaFolder("/smh/", WS_A), `smh/${WS_A}`);
    assert.notEqual(folderA, folderB);
    assert.throws(() => workspaceMediaFolder("smh", ""));
    assert.throws(() => workspaceMediaFolder("smh", "a/b"));
    assert.throws(() => workspaceMediaFolder("smh", ".."));
  });

  test("public ids must be inside the workspace's folder", () => {
    assert.ok(isPublicIdInFolder(`${folderA}/abc123`, folderA));
    assert.ok(!isPublicIdInFolder(`${folderB}/abc123`, folderA));
    assert.ok(!isPublicIdInFolder(folderA, folderA));
    assert.ok(!isPublicIdInFolder(`${folderA}/`, folderA));
    assert.ok(!isPublicIdInFolder(`${folderA}/../${WS_B}/abc`, folderA));
    assert.ok(!isPublicIdInFolder(`${folderA}//abc`, folderA));
    // A workspace id that starts with another's doesn't share its folder.
    assert.ok(!isPublicIdInFolder(`${folderA}x/abc`, folderA));
    assert.ok(!isPublicIdInFolder("social-media-handler/abc123", folderA));
  });

  test("delivery URLs give back their public id, and nothing else counts", () => {
    assert.equal(publicIdOfDeliveryUrl(url("image", `${folderA}/abc`, "jpg"), "demo-cloud", "image"), `${folderA}/abc`);
    assert.equal(
      publicIdOfDeliveryUrl(`https://res.cloudinary.com/demo-cloud/video/upload/${folderA}/clip.mp4`, "demo-cloud", "video"),
      `${folderA}/clip`,
    );
    assert.equal(publicIdOfDeliveryUrl(url("image", `${folderA}/abc`, "jpg"), "demo-cloud", "video"), null);
    assert.equal(publicIdOfDeliveryUrl(url("image", `${folderA}/abc`, "jpg"), "other-cloud", "image"), null);
    assert.equal(publicIdOfDeliveryUrl(`http://res.cloudinary.com/demo-cloud/image/upload/${folderA}/abc.jpg`, "demo-cloud", "image"), null);
    assert.equal(publicIdOfDeliveryUrl(`https://evil.example/demo-cloud/image/upload/${folderA}/abc.jpg`, "demo-cloud", "image"), null);
    assert.equal(publicIdOfDeliveryUrl(`https://u:p@res.cloudinary.com/demo-cloud/image/upload/${folderA}/abc.jpg`, "demo-cloud", "image"), null);
    assert.equal(publicIdOfDeliveryUrl(`${url("image", `${folderA}/abc`, "jpg")}?x=1`, "demo-cloud", "image"), null);
    assert.equal(publicIdOfDeliveryUrl("not a url", "demo-cloud", "image"), null);
    assert.equal(publicIdOfDeliveryUrl(url("image", `${folderA}/abc`, "jpg"), "", "image"), null);
  });

  test("URLs must be in the workspace's folder", () => {
    assert.ok(isDeliveryUrlInFolder(url("image", `${folderA}/abc`, "jpg"), a));
    assert.ok(isDeliveryUrlInFolder(url("video", `${folderA}/clip`, "mp4"), a));
    assert.ok(!isDeliveryUrlInFolder(url("image", `${folderB}/abc`, "jpg"), a));
    // Transformations put something else before the folder.
    assert.ok(!isDeliveryUrlInFolder(`https://res.cloudinary.com/demo-cloud/image/upload/c_fill,w_100/v1/${folderA}/abc.jpg`, a));
  });

  test("a post's media item must be this workspace's upload, with a URL for that same file", () => {
    const item = { url: url("image", `${folderA}/abc`, "jpg"), publicId: `${folderA}/abc`, type: "image" as const };
    assert.ok(isWorkspaceMediaItem(item, a));
    assert.ok(isWorkspaceMediaItem({ url: url("video", `${folderA}/clip`, "mov"), publicId: `${folderA}/clip`, type: "video" }, a));
    // Another workspace's upload.
    assert.ok(!isWorkspaceMediaItem({ ...item, url: url("image", `${folderB}/abc`, "jpg"), publicId: `${folderB}/abc` }, a));
    // Own public id, someone else's URL (or the reverse).
    assert.ok(!isWorkspaceMediaItem({ ...item, url: url("image", `${folderB}/abc`, "jpg") }, a));
    assert.ok(!isWorkspaceMediaItem({ ...item, publicId: `${folderB}/abc` }, a));
    // URL and public id of different files, the wrong type, or no public id.
    assert.ok(!isWorkspaceMediaItem({ ...item, publicId: `${folderA}/other` }, a));
    assert.ok(!isWorkspaceMediaItem({ ...item, type: "video" }, a));
    assert.ok(!isWorkspaceMediaItem({ ...item, publicId: null }, a));
    assert.ok(!isWorkspaceMediaItem({ ...item, url: "https://example.com/abc.jpg" }, a));
  });
});

describe("calendar grid", () => {
  test("weeks start on Monday and pad with the neighbouring months", () => {
    // March 2026: the 1st is a Sunday, the 31st a Tuesday.
    const weeks = monthGrid({ year: 2026, month: 2 }, new Date(2026, 2, 10, 12));
    assert.equal(weeks.length, 6);
    for (const week of weeks) assert.equal(week.length, 7);
    assert.equal(weeks[0][0].key, "2026-02-23");
    assert.equal(weeks[0][0].date.getDay(), 1);
    assert.equal(weeks[0][0].inMonth, false);
    assert.equal(weeks[0][6].key, "2026-03-01");
    assert.equal(weeks[0][6].inMonth, true);
    assert.equal(weeks[5][6].key, "2026-04-05");
    assert.equal(weeks[5][6].inMonth, false);
  });

  test("marks today and past days", () => {
    const days = monthGrid({ year: 2026, month: 2 }, new Date(2026, 2, 10, 12)).flat();
    const today = days.filter((d) => d.isToday);
    assert.deepEqual(today.map((d) => d.key), ["2026-03-10"]);
    assert.equal(days.find((d) => d.key === "2026-03-09")?.isPast, true);
    assert.equal(days.find((d) => d.key === "2026-03-10")?.isPast, false);
    assert.equal(days.find((d) => d.key === "2026-03-11")?.isPast, false);
  });

  test("a month that starts on Monday needs no leading padding", () => {
    // June 2026 starts on a Monday.
    const { start, end } = gridRange({ year: 2026, month: 5 });
    assert.equal(localDayKey(start), "2026-06-01");
    assert.equal(localDayKey(end), "2026-07-06");
  });

  test("month params", () => {
    assert.deepEqual(parseMonthParam("2026-03"), { year: 2026, month: 2 });
    assert.equal(parseMonthParam("2026-13"), null);
    assert.equal(parseMonthParam("26-03"), null);
    assert.equal(parseMonthParam(undefined), null);
    assert.deepEqual(shiftMonth({ year: 2026, month: 0 }, -1), { year: 2025, month: 11 });
    assert.deepEqual(shiftMonth({ year: 2026, month: 11 }, 1), { year: 2027, month: 0 });
    assert.equal(parseDayParam("2026-02-30"), null);
    assert.equal(parseDayParam("2026-02-28"), "2026-02-28");
  });

  test("groups posts by local day, sorted by time, skipping undated drafts", () => {
    const base = { publishedAt: null, updatedAt: new Date(2026, 0, 1).toISOString() };
    const posts = [
      { id: "b", status: "scheduled" as const, scheduledAt: new Date(2026, 2, 12, 15, 0).toISOString(), ...base },
      { id: "a", status: "scheduled" as const, scheduledAt: new Date(2026, 2, 12, 9, 30).toISOString(), ...base },
      { id: "c", status: "draft" as const, scheduledAt: null, ...base },
      {
        id: "d",
        status: "published" as const,
        scheduledAt: new Date(2026, 2, 11, 8, 0).toISOString(),
        publishedAt: new Date(2026, 2, 13, 8, 1).toISOString(),
        updatedAt: base.updatedAt,
      },
    ];
    const byDay = groupPostsByDay(posts);
    assert.deepEqual(byDay.get("2026-03-12")?.map((p) => p.id), ["a", "b"]);
    // Published posts sit on the day they went out.
    assert.deepEqual(byDay.get("2026-03-13")?.map((p) => p.id), ["d"]);
    assert.equal(byDay.get("2026-03-11"), undefined);
    assert.equal([...byDay.values()].flat().some((p) => p.id === "c"), false);
  });

  test("moving to another day keeps the local time of day", () => {
    const moved = new Date(moveToDay(new Date(2026, 2, 12, 9, 30).toISOString(), "2026-03-20"));
    assert.equal(localDayKey(moved), "2026-03-20");
    assert.equal(moved.getHours(), 9);
    assert.equal(moved.getMinutes(), 30);
  });

  test("datetime-local values round-trip through ISO", () => {
    const local = "2026-03-12T09:30";
    const iso = localInputToIso(local);
    assert.ok(iso);
    assert.equal(toLocalInputValue(new Date(iso)), local);
    assert.equal(localInputToIso("2026-03-12"), null);
  });
});

describe("demo posts", () => {
  test("the same now gives the same posts", () => {
    assert.deepEqual(demoPosts(NOW), demoPosts(new Date(NOW)));
    assert.equal(demoPost("demo-post-01", NOW)?.text, demoPosts(NOW)[0].text);
    assert.equal(demoPost("nope", NOW), null);
  });

  test("about 17 posts: past ones published or failed, upcoming ones scheduled, a couple of drafts", () => {
    const posts = demoPosts(NOW);
    assert.ok(posts.length >= 14 && posts.length <= 20);
    assert.equal(new Set(posts.map((p) => p.id)).size, posts.length);

    const count = (status: Post["status"]) => posts.filter((p) => p.status === status).length;
    assert.ok(count("published") >= 3);
    assert.ok(count("scheduled") >= 3);
    assert.ok(count("draft") >= 2);
    assert.ok(count("failed") >= 1);

    for (const post of posts) {
      if (post.status === "scheduled") {
        const at = Date.parse(post.scheduledAt ?? "");
        assert.ok(at > NOW.getTime(), `${post.id} should be in the future`);
        assert.ok(at < NOW.getTime() + 21 * 86_400_000, `${post.id} should be within three weeks`);
      }
      if (post.status === "published" || post.status === "partial") {
        assert.ok(Date.parse(post.publishedAt ?? "") < NOW.getTime(), `${post.id} should be in the past`);
        assert.ok(Object.keys(post.results).length > 0);
      }
    }
  });

  test("every demo post targets demo accounts, with results per account", () => {
    const posts = demoPosts(NOW);
    for (const post of posts) {
      assert.ok(post.accountIds.length > 0);
      for (const id of post.accountIds) assert.ok(demoAccountById(id), `${id} is a demo account`);
      assert.deepEqual(post.platforms, platformsOfAccounts(post.accountIds));
      for (const [id, result] of Object.entries(post.results)) {
        assert.ok(post.accountIds.includes(id));
        assert.equal(result.platform, platformOfAccountId(id));
        assert.ok(result.accountName.length > 0);
      }
      for (const m of post.media) assert.ok(isDemoMediaUrl(m.url));
    }
    // Some posts go to both Instagram accounts.
    const instagram = DEMO_ACCOUNT_LIST.filter((a) => a.platform === "instagram").map((a) => a.id);
    assert.ok(posts.some((p) => instagram.every((id) => p.accountIds.includes(id))));
  });

  test("the failed post has a believable error and the partial post fails on one account only", () => {
    const posts = demoPosts(NOW);
    const failed = posts.find((p) => p.status === "failed");
    assert.ok(failed);
    const errors = Object.values(failed.results).map((r) => r.error ?? "");
    assert.ok(errors.every((e) => e.length > 20));

    const partial = posts.find((p) => p.status === "partial");
    assert.ok(partial);
    const statuses = Object.values(partial.results).map((r) => r.status);
    assert.ok(statuses.includes("published"));
    assert.equal(statuses.filter((s) => s === "failed").length, 1);
  });

  test("demo posts are valid for what they claim to be", () => {
    for (const post of demoPosts(NOW)) {
      const intent = post.status === "draft" ? "draft" : "publish";
      // Full media items: the Story, Reel and Short limits (length, shape) are checked too.
      const issues = validatePost(post, { intent, now: NOW });
      assert.deepEqual(issues, [], `${post.id}: ${messages(issues).join("; ")}`);
      const typesOnly = validatePost({ ...post, media: post.media.map((m: MediaItem) => ({ type: m.type })) }, { intent, now: NOW });
      assert.deepEqual(typesOnly, [], `${post.id}: ${messages(typesOnly).join("; ")}`);
    }
  });

  test("the demo has Stories, a Reel and a Short", () => {
    const tags = demoPosts(NOW).flatMap((p) => specialFormats(p).map((t) => `${t.platform}:${t.format}`));
    assert.ok(tags.includes("instagram:story"));
    assert.ok(tags.includes("facebook:story"));
    assert.ok(tags.includes("instagram:reel"));
    assert.ok(tags.includes("youtube:short"));
    assert.ok(demoPosts(NOW).some((p) => p.status === "published" && specialFormats(p).some((t) => t.format === "story")));
  });
});

describe("targets", () => {
  test("account ids map to platforms", () => {
    assert.equal(platformOfAccountId("instagram:123"), "instagram");
    assert.equal(platformOfAccountId("x:9"), "x");
    assert.equal(platformOfAccountId("myspace:1"), null);
    assert.equal(platformOfAccountId("nocolon"), null);
    assert.deepEqual(platformsOfAccounts(["x:1", "instagram:2", "x:3"]), ["instagram", "x"]);
  });

  test("labels come from known accounts, then saved results; retries skip published accounts", () => {
    const post = {
      accountIds: ["instagram:1", "instagram:2", "x:3"],
      results: {
        "instagram:1": { platform: "instagram" as const, accountName: "Old name", status: "published" as const, at: NOW.toISOString() },
        "x:3": { platform: "x" as const, accountName: "Shop on X", status: "failed" as const, error: "rate limited", at: NOW.toISOString() },
      },
    };
    const labels = postTargets(post, [{ id: "instagram:1", name: "Lumen & Leaf", handle: "lumenandleaf" }]);
    assert.deepEqual(
      labels.map((l) => [l.id, l.name, l.result?.status ?? null]),
      [
        ["instagram:1", "Lumen & Leaf", "published"],
        ["instagram:2", "instagram:2", null],
        ["x:3", "Shop on X", "failed"],
      ],
    );
    assert.deepEqual(pendingTargets(post), ["instagram:2", "x:3"]);
  });
});
