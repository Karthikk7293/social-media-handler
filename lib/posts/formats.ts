/**
 * Post formats per platform: a feed post, a Reel, a Story or a Short. Each
 * platform's override may carry a `format`; without one a post goes out the
 * way it always has ("post"). The rules here are shared by the composer, the
 * server-side validation and the publish planners, so they all agree.
 *
 * Limits come from the platforms' docs:
 * - Instagram Stories and Reels: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
 *   (story video 3-60 s; reel 3 s-15 min)
 * - Facebook Page Stories: https://developers.facebook.com/docs/page-stories-api (video story at most 60 s)
 * - YouTube Shorts: https://support.google.com/youtube/answer/15424877 (square or vertical, up to 3 minutes)
 *
 * Pure: relative .ts imports only, safe for client components and tests.
 */
import type { MediaItem, Platform, PlatformContent, Post, PostFormat } from "../types.ts";
import { PLATFORM_INFO, PLATFORMS } from "../platforms/meta.ts";

export const POST_FORMATS = ["post", "reel", "story", "short"] as const satisfies readonly PostFormat[];

export const DEFAULT_FORMAT: PostFormat = "post";

export interface FormatRule {
  format: PostFormat;
  /** What the platform calls it ("Feed", "Reel", "Story", "Video", "Short", "Post"). */
  label: string;
  /** One or two sentences on what it takes, shown under the format picker. */
  hint: string;
  /** Exactly one media item (Reels, Stories, Shorts). */
  singleMedia: boolean;
  /** Media types it takes; null means whatever the platform's regular posts take. */
  mediaTypes: readonly MediaItem["type"][] | null;
  /** Video length limits in seconds; null means not checked here. */
  minVideoSec: number | null;
  maxVideoSec: number | null;
  /** The video must be vertical or square (YouTube Shorts). */
  verticalOrSquare: boolean;
  /** The post text is shown (caption, description or post). Stories have no caption. */
  showsText: boolean;
}

const regular = (label: string, hint: string): FormatRule => ({
  format: "post",
  label,
  hint,
  singleMedia: false,
  mediaTypes: null,
  minVideoSec: null,
  maxVideoSec: null,
  verticalOrSquare: false,
  showsText: true,
});

/** Instagram story video: 3-60 seconds. */
export const INSTAGRAM_STORY_VIDEO_SEC = { min: 3, max: 60 } as const;
/** Instagram Reels through the API: 3 seconds to 15 minutes. */
export const INSTAGRAM_REEL_VIDEO_SEC = { min: 3, max: 15 * 60 } as const;
/** Facebook Page video stories: 3 seconds (the spec's minimum) to 60 seconds. */
export const FACEBOOK_STORY_VIDEO_SEC = { min: 3, max: 60 } as const;
/** YouTube treats square or vertical videos up to 3 minutes as Shorts. */
export const YOUTUBE_SHORT_MAX_SEC = 180;

/** The formats each platform offers, default first. */
export const FORMAT_RULES: Record<Platform, readonly FormatRule[]> = {
  instagram: [
    regular("Feed", "A photo, a carousel of up to 10 items, or one video (Instagram posts a single video as a Reel)."),
    {
      format: "reel",
      label: "Reel",
      hint: "One video of 3 seconds to 15 minutes; vertical 9:16 looks best. The text is the caption.",
      singleMedia: true,
      mediaTypes: ["video"],
      minVideoSec: INSTAGRAM_REEL_VIDEO_SEC.min,
      maxVideoSec: INSTAGRAM_REEL_VIDEO_SEC.max,
      verticalOrSquare: false,
      showsText: true,
    },
    {
      format: "story",
      label: "Story",
      hint:
        "One photo or one video of 3 to 60 seconds, shown for 24 hours; 9:16 fills the screen. Stories have no caption, so the text isn't posted. " +
        "Instagram only lets business accounts (not creator accounts) publish Stories through its API.",
      singleMedia: true,
      mediaTypes: ["image", "video"],
      minVideoSec: INSTAGRAM_STORY_VIDEO_SEC.min,
      maxVideoSec: INSTAGRAM_STORY_VIDEO_SEC.max,
      verticalOrSquare: false,
      showsText: false,
    },
  ],
  facebook: [
    regular("Post", "Text, up to 10 photos, or one video on the Page's feed."),
    {
      format: "story",
      label: "Story",
      // Meta also says story media can't come from an earlier published post; each story here is a fresh upload, so that never applies.
      hint: "One photo or one video of 3 to 60 seconds, shown for 24 hours; 9:16 fills the screen. Stories have no caption, so the text isn't posted.",
      singleMedia: true,
      mediaTypes: ["image", "video"],
      minVideoSec: FACEBOOK_STORY_VIDEO_SEC.min,
      maxVideoSec: FACEBOOK_STORY_VIDEO_SEC.max,
      verticalOrSquare: false,
      showsText: false,
    },
  ],
  youtube: [
    regular("Video", "One video with a title. The text becomes the description."),
    {
      format: "short",
      label: "Short",
      hint:
        "One vertical or square video of up to 3 minutes. YouTube makes it a Short from its shape and length; " +
        "the title, description and privacy work as for any video.",
      singleMedia: true,
      mediaTypes: ["video"],
      minVideoSec: null,
      maxVideoSec: YOUTUBE_SHORT_MAX_SEC,
      verticalOrSquare: true,
      showsText: true,
    },
  ],
  x: [regular("Post", "Text with up to 4 images.")],
};

export function isPostFormat(value: unknown): value is PostFormat {
  return typeof value === "string" && (POST_FORMATS as readonly string[]).includes(value);
}

/** Formats the platform offers (always starts with its default). */
export function formatsFor(platform: Platform): readonly FormatRule[] {
  return FORMAT_RULES[platform];
}

export function supportsFormat(platform: Platform, format: PostFormat): boolean {
  return FORMAT_RULES[platform].some((r) => r.format === format);
}

/** The rule for a format on a platform; the platform's default when it doesn't offer that format. */
export function formatRule(platform: Platform, format: PostFormat | undefined | null): FormatRule {
  const rules = FORMAT_RULES[platform];
  return rules.find((r) => r.format === format) ?? rules[0];
}

/**
 * The format a platform's version of a post uses. Missing or unsupported
 * values mean the default, so posts saved before formats existed (and a
 * stray "story" on X) behave exactly as before.
 */
export function formatOf(overrides: Partial<Record<Platform, PlatformContent>> | undefined | null, platform: Platform): PostFormat {
  const format = overrides?.[platform]?.format;
  return isPostFormat(format) && supportsFormat(platform, format) ? format : DEFAULT_FORMAT;
}

/** "Instagram Story", "YouTube Short", "Facebook Post". */
export function formatName(platform: Platform, format: PostFormat): string {
  return `${PLATFORM_INFO[platform].name} ${formatRule(platform, format).label}`;
}

export interface PostFormatTag {
  platform: Platform;
  format: Exclude<PostFormat, "post">;
  label: string;
}

/** The platforms of a post that use a format other than the default, for badges. */
export function specialFormats(post: Pick<Post, "platforms" | "overrides">): PostFormatTag[] {
  return PLATFORMS.flatMap((platform) => {
    if (!post.platforms.includes(platform)) return [];
    const format = formatOf(post.overrides, platform);
    return format === "post" ? [] : [{ platform, format, label: formatRule(platform, format).label }];
  });
}

/** 45 -> "45 seconds", 60.4 -> "60.4 seconds", 180 -> "3 minutes", 900 -> "15 minutes", 200 -> "3 min 20 s". */
export function describeSeconds(sec: number): string {
  if (sec < 120) {
    const rounded = Math.round(sec * 10) / 10;
    return `${rounded} ${rounded === 1 ? "second" : "seconds"}`;
  }
  const whole = Math.round(sec);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return rest === 0 ? `${minutes} minutes` : `${minutes} min ${rest} s`;
}

/** What the format checks on media: the type always; size and length when known. */
export type FormatMedia = Pick<MediaItem, "type"> & Partial<Pick<MediaItem, "width" | "height" | "durationSec">>;

/**
 * Problems with the media for a non-default format, as plain sentences
 * (empty when it's fine or the format is the default). Length and shape are
 * only checked when known (Cloudinary reports them on upload).
 */
export function formatMediaProblems(platform: Platform, format: PostFormat, media: readonly FormatMedia[]): string[] {
  const rule = formatRule(platform, format);
  if (rule.format === "post" || !rule.singleMedia) return [];
  const name = formatName(platform, rule.format);
  const videoOnly = rule.mediaTypes !== null && rule.mediaTypes.length === 1 && rule.mediaTypes[0] === "video";
  const wants = videoOnly ? "one video" : "one photo or one video";

  if (media.length === 0) return [`${name} needs ${wants}.`];
  if (media.length > 1) return [`${name} takes exactly ${wants}; this post has ${media.length} media items.`];

  const [item] = media;
  if (rule.mediaTypes && !rule.mediaTypes.includes(item.type)) {
    return [`${name} takes a video, not a photo.`];
  }
  if (item.type !== "video") return [];

  const problems: string[] = [];
  const duration = item.durationSec ?? null;
  if (duration !== null && rule.maxVideoSec !== null && duration > rule.maxVideoSec) {
    problems.push(`${name} videos can be up to ${describeSeconds(rule.maxVideoSec)}; this one is ${describeSeconds(duration)}.`);
  }
  if (duration !== null && rule.minVideoSec !== null && duration < rule.minVideoSec) {
    problems.push(`${name} videos must be at least ${describeSeconds(rule.minVideoSec)}; this one is ${describeSeconds(duration)}.`);
  }
  const { width, height } = item;
  if (rule.verticalOrSquare && width && height && width > height) {
    problems.push(`${name}s must be vertical or square; this video is ${width}×${height} (landscape). Use a 9:16 or 1:1 video, or post it as a regular video.`);
  }
  return problems;
}

/**
 * What couldn't be checked for a format because the upload didn't report it
 * (a video's length or shape). Shown as a note, not an error.
 */
export function formatMediaUnknowns(platform: Platform, format: PostFormat, media: readonly FormatMedia[]): string[] {
  const rule = formatRule(platform, format);
  if (rule.format === "post" || media.length !== 1 || media[0].type !== "video") return [];
  const [item] = media;
  const name = formatName(platform, rule.format);
  const lengthUnknown = (rule.maxVideoSec !== null || rule.minVideoSec !== null) && (item.durationSec ?? null) === null;
  const shapeUnknown = rule.verticalOrSquare && (!item.width || !item.height);
  if (!lengthUnknown && !shapeUnknown) return [];
  const limits: string[] = [];
  if (rule.verticalOrSquare) limits.push("vertical or square");
  if (rule.minVideoSec !== null && rule.maxVideoSec !== null) {
    limits.push(`${describeSeconds(rule.minVideoSec)} to ${describeSeconds(rule.maxVideoSec)} long`);
  } else if (rule.maxVideoSec !== null) {
    limits.push(`up to ${describeSeconds(rule.maxVideoSec)} long`);
  }
  return [`Couldn't read this video's ${lengthUnknown && shapeUnknown ? "length and shape" : lengthUnknown ? "length" : "shape"}. ${name} videos must be ${limits.join(" and ")}.`];
}
