/**
 * What the media uploader accepts. Shared by the browser (file picker,
 * pre-upload checks) and the server (signed upload params), so both refuse
 * the same files. Pure: safe for client components and tests.
 *
 * Sizes follow Cloudinary's free plan (10 MB per image, 100 MB per video),
 * which also sit inside what Instagram, Facebook, YouTube and X accept.
 */

export type MediaKind = "image" | "video";

export interface MediaKindRule {
  /** Largest file in bytes. */
  maxBytes: number;
  /** MIME types the file picker offers and the browser check accepts. */
  mimeTypes: readonly string[];
  /** Cloudinary format names (sent as `allowed_formats`, so Cloudinary refuses anything else). */
  formats: readonly string[];
}

export const MEDIA_RULES: Record<MediaKind, MediaKindRule> = {
  image: {
    maxBytes: 10 * 1024 * 1024,
    mimeTypes: ["image/jpeg", "image/png", "image/webp"],
    formats: ["jpg", "jpeg", "png", "webp"],
  },
  video: {
    maxBytes: 100 * 1024 * 1024,
    mimeTypes: ["video/mp4", "video/quicktime"],
    formats: ["mp4", "mov"],
  },
};

/** Most media items one post can carry (Instagram/Facebook carousels top out at 10). */
export const MAX_MEDIA_PER_POST = 10;

/** `accept` attribute for the file input. */
export const MEDIA_ACCEPT = [...MEDIA_RULES.image.mimeTypes, ...MEDIA_RULES.video.mimeTypes].join(",");

export function mediaKindOf(mimeType: string): MediaKind | null {
  if (MEDIA_RULES.image.mimeTypes.includes(mimeType)) return "image";
  if (MEDIA_RULES.video.mimeTypes.includes(mimeType)) return "video";
  return null;
}

function formatMegabytes(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

/** Why a file can't be used, or null when it's fine. */
export function checkMediaFile(file: { type: string; size: number; name: string }): string | null {
  const kind = mediaKindOf(file.type);
  if (!kind) return `${file.name}: use a JPG, PNG or WebP image, or an MP4 or MOV video.`;
  const rule = MEDIA_RULES[kind];
  if (file.size > rule.maxBytes) {
    return `${file.name} is ${formatMegabytes(file.size)}; ${kind === "image" ? "images" : "videos"} can be up to ${formatMegabytes(rule.maxBytes)}.`;
  }
  return null;
}
