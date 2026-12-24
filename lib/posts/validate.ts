/**
 * Checks a post against what each selected platform accepts. Used live in the
 * composer (inline messages) and again in the server actions, so the browser
 * and the server agree. Pure: relative .ts imports only.
 */
import type { Platform, PlatformContent } from "../types.ts";
import { countChars, PLATFORM_INFO, PLATFORMS } from "../platforms/meta.ts";
import { formatMediaProblems, formatMediaUnknowns, formatName, formatOf, formatRule, type FormatMedia } from "./formats.ts";

export interface DraftInput {
  text: string;
  /** Platforms of the target accounts (validation is per platform; every account of a platform gets the same content). */
  platforms: readonly Platform[];
  overrides: Partial<Record<Platform, PlatformContent>>;
  /** Width, height and length are optional: format checks use them when the upload reported them. */
  media: readonly FormatMedia[];
  /** ISO time; only checked when scheduling. */
  scheduledAt?: string | null;
}

export type IssueField = "platforms" | "text" | "title" | "media" | "scheduledAt";

export interface ValidationIssue {
  /** null for problems that aren't about one platform. */
  platform: Platform | null;
  field: IssueField;
  message: string;
}

/**
 * - draft: only what keeps a saved draft sane (something to save, hard caps).
 * - publish: everything every selected platform needs.
 * - schedule: publish checks plus a time in the future.
 */
export type ValidationIntent = "draft" | "schedule" | "publish";

/** Scheduled times must be at least this far ahead. */
export const MIN_SCHEDULE_LEAD_MS = 60_000;
/** And no further ahead than this. */
export const MAX_SCHEDULE_AHEAD_MS = 366 * 86_400_000;
/** Hard caps for anything stored, whatever the platforms. */
export const MAX_TEXT_CHARS = 63_206;
export const MAX_MEDIA_ITEMS = 10;

/** The text a platform will get: its own override when it has one, else the shared text. */
export function effectiveText(draft: Pick<DraftInput, "text" | "overrides">, platform: Platform): string {
  const own = draft.overrides[platform]?.text;
  return typeof own === "string" && own.trim() !== "" ? own : draft.text;
}

/** Whether the platform uses its own text rather than the shared text. */
export function hasOwnText(draft: Pick<DraftInput, "overrides">, platform: Platform): boolean {
  const own = draft.overrides[platform]?.text;
  return typeof own === "string" && own.trim() !== "";
}

export interface CharStatus {
  count: number;
  limit: number;
  over: number;
}

export function textStatus(draft: Pick<DraftInput, "text" | "overrides">, platform: Platform): CharStatus {
  const limit = PLATFORM_INFO[platform].textLimit;
  const count = countChars(platform, effectiveText(draft, platform));
  return { count, limit, over: Math.max(0, count - limit) };
}

export function titleStatus(draft: Pick<DraftInput, "overrides">, platform: Platform): CharStatus | null {
  const limit = PLATFORM_INFO[platform].titleLimit;
  if (limit === null) return null;
  const count = countChars(platform, (draft.overrides[platform]?.title ?? "").trim());
  return { count, limit, over: Math.max(0, count - limit) };
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function hasAnyContent(draft: DraftInput): boolean {
  if (draft.text.trim() !== "" || draft.media.length > 0) return true;
  return PLATFORMS.some((p) => hasOwnText(draft, p) || (draft.overrides[p]?.title ?? "").trim() !== "");
}

function checkPlatform(draft: DraftInput, platform: Platform): ValidationIssue[] {
  const info = PLATFORM_INFO[platform];
  const issues: ValidationIssue[] = [];
  const add = (field: IssueField, message: string) => issues.push({ platform, field, message });
  const rule = formatRule(platform, formatOf(draft.overrides, platform));

  const images = draft.media.filter((m) => m.type === "image").length;
  const videos = draft.media.filter((m) => m.type === "video").length;
  const text = effectiveText(draft, platform);

  // Stories have no caption: the text isn't sent, so it can't be missing or too long there.
  if (rule.showsText) {
    if (text.trim() === "" && draft.media.length === 0) {
      add("text", `${info.name}: write some text or add media.`);
    }

    const chars = textStatus(draft, platform);
    if (chars.over > 0) {
      add("text", `${info.name}: ${chars.count.toLocaleString("en")} of ${chars.limit.toLocaleString("en")} characters, ${plural(chars.over, "character")} over.`);
    }
  }

  if (rule.format !== "post") {
    // Reels, Stories and Shorts take exactly one item; their own checks replace the post-count ones.
    for (const message of formatMediaProblems(platform, rule.format, draft.media)) add("media", message);
  } else {
    issues.push(...checkPostMedia(platform, images, videos));
  }

  const title = titleStatus(draft, platform);
  if (title) {
    if (title.count === 0) add("title", `${info.name} needs a title.`);
    else if (title.over > 0) add("title", `${info.name} title: ${title.count} of ${title.limit} characters, ${plural(title.over, "character")} over.`);
  }

  return issues;
}

/** Media checks for a regular post (the default format). */
function checkPostMedia(platform: Platform, images: number, videos: number): ValidationIssue[] {
  const info = PLATFORM_INFO[platform];
  const issues: ValidationIssue[] = [];
  const add = (message: string) => issues.push({ platform, field: "media", message });

  if (info.requiresMedia && images + videos === 0) {
    add(info.videoOnly ? `${info.name} needs a video.` : `${info.name} needs at least one image or video.`);
  }

  if (info.videoOnly) {
    if (images > 0) add(`${info.name} only takes a video. Remove the ${images === 1 ? "image" : "images"}.`);
    if (videos > 1) add(`${info.name} takes exactly one video; this post has ${videos}.`);
  } else {
    if (images > info.maxImages) add(`${info.name} allows up to ${plural(info.maxImages, "image")}; this post has ${images}.`);
    if (info.maxVideos === 0 && videos > 0) {
      add(`${info.name} posts from here can't include video. Remove the video or untick ${info.name}.`);
    } else if (videos > info.maxVideos) {
      add(`${info.name} allows ${plural(info.maxVideos, "video")} per post; this post has ${videos}.`);
    }
    const maxItems = Math.max(info.maxImages, info.maxVideos);
    if (images + videos > maxItems && images <= info.maxImages && videos <= info.maxVideos) {
      add(`${info.name} allows up to ${plural(maxItems, "item")} per post.`);
    }
    if (platform === "facebook" && images > 0 && videos > 0) {
      add("Facebook can't mix photos and a video in one post.");
    }
  }
  return issues;
}

/** Every problem with the draft for the given intent; empty when it can go ahead. */
export function validatePost(
  draft: DraftInput,
  options: { intent: ValidationIntent; now?: Date },
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const now = options.now ?? new Date();

  // Hard caps, whatever the intent.
  if ([...draft.text].length > MAX_TEXT_CHARS) {
    issues.push({ platform: null, field: "text", message: `The text is longer than ${MAX_TEXT_CHARS.toLocaleString("en")} characters.` });
  }
  if (draft.media.length > MAX_MEDIA_ITEMS) {
    issues.push({ platform: null, field: "media", message: `A post can have up to ${MAX_MEDIA_ITEMS} media items.` });
  }

  if (options.intent === "draft") {
    if (!hasAnyContent(draft)) {
      issues.push({ platform: null, field: "text", message: "Write something or add media before saving." });
    }
    return issues;
  }

  if (draft.platforms.length === 0) {
    issues.push({ platform: null, field: "platforms", message: "Pick at least one account to post to." });
  }
  for (const platform of PLATFORMS) {
    if (draft.platforms.includes(platform)) issues.push(...checkPlatform(draft, platform));
  }

  if (options.intent === "schedule") {
    const at = draft.scheduledAt ? Date.parse(draft.scheduledAt) : Number.NaN;
    if (!draft.scheduledAt || Number.isNaN(at)) {
      issues.push({ platform: null, field: "scheduledAt", message: "Pick a date and time to publish." });
    } else if (at < now.getTime() + MIN_SCHEDULE_LEAD_MS) {
      issues.push({ platform: null, field: "scheduledAt", message: "Pick a time at least a minute from now." });
    } else if (at > now.getTime() + MAX_SCHEDULE_AHEAD_MS) {
      issues.push({ platform: null, field: "scheduledAt", message: "Pick a time within the next year." });
    }
  }

  return issues;
}

/**
 * Things worth knowing that don't stop the post: text a Story won't show, or
 * a video whose length or shape the upload didn't report. Shown as notes in
 * the composer; never block saving, scheduling or publishing.
 */
export function postNotes(draft: Pick<DraftInput, "text" | "platforms" | "overrides" | "media">): ValidationIssue[] {
  const notes: ValidationIssue[] = [];
  for (const platform of PLATFORMS) {
    if (!draft.platforms.includes(platform)) continue;
    const rule = formatRule(platform, formatOf(draft.overrides, platform));
    if (rule.format === "post") continue;
    if (!rule.showsText && effectiveText(draft, platform).trim() !== "") {
      notes.push({
        platform,
        field: "text",
        message: `${formatName(platform, rule.format)} has no caption, so the text isn't posted to ${PLATFORM_INFO[platform].name}.`,
      });
    }
    for (const message of formatMediaUnknowns(platform, rule.format, draft.media)) notes.push({ platform, field: "media", message });
  }
  return notes;
}

/** Issues for one platform (or the general ones with platform null). */
export function issuesFor(issues: readonly ValidationIssue[], platform: Platform | null, field?: IssueField): ValidationIssue[] {
  return issues.filter((i) => i.platform === platform && (field === undefined || i.field === field));
}
