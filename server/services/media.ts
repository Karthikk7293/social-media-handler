import "server-only";
import { createHash } from "node:crypto";
import { config, flags } from "../env";
import { MEDIA_RULES, type MediaKind } from "../../lib/media/limits";

export { checkMediaFile, MAX_MEDIA_PER_POST, MEDIA_ACCEPT, MEDIA_RULES, mediaKindOf, type MediaKind } from "../../lib/media/limits";

/**
 * Signed uploads straight from the browser to Cloudinary. The server only
 * signs the upload parameters; the file never passes through this app, and
 * the API secret never leaves the server.
 *
 * Signature (Cloudinary "authentication signatures"): every upload parameter
 * except file, cloud_name, resource_type and api_key, sorted by name, joined
 * as name=value with "&", followed directly by the API secret, hashed with
 * SHA-1 (hex). Valid for one hour from `timestamp`.
 */

const NEVER_SIGNED = new Set(["file", "cloud_name", "resource_type", "api_key"]);

export function signUploadParams(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .filter((key) => !NEVER_SIGNED.has(key) && params[key] !== "")
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(toSign + apiSecret).digest("hex");
}

/** Everything the browser needs for one upload. No secrets. */
export interface SignedUpload {
  uploadUrl: string;
  cloudName: string;
  apiKey: string;
  /** Sent as-is in the upload form, alongside `file`, `api_key` and `signature`. */
  params: { timestamp: number; folder: string; allowed_formats: string };
  signature: string;
}

/** Signs one upload of the given kind. Throws when Cloudinary isn't configured. */
export function createSignedUpload(kind: MediaKind, now: Date = new Date()): SignedUpload {
  const c = config();
  if (!flags.media() || !c.cloudinaryCloudName || !c.cloudinaryApiKey || !c.cloudinaryApiSecret) {
    throw new Error("Cloudinary isn't configured");
  }
  const params = {
    timestamp: Math.floor(now.getTime() / 1000),
    folder: c.cloudinaryFolder,
    allowed_formats: MEDIA_RULES[kind].formats.join(","),
  };
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(c.cloudinaryCloudName)}/${kind}/upload`,
    cloudName: c.cloudinaryCloudName,
    apiKey: c.cloudinaryApiKey,
    params,
    signature: signUploadParams(params, c.cloudinaryApiSecret),
  };
}

/**
 * True when `url` is an https delivery URL of this account's uploads
 * (https://res.cloudinary.com/<cloud>/image|video/upload/...). Posts only
 * accept media from here, so a crafted request can't make the platforms
 * fetch arbitrary URLs.
 */
export function isOwnMediaUrl(url: string): boolean {
  const cloud = config().cloudinaryCloudName;
  if (!cloud) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com" || parsed.port !== "") return false;
  if (parsed.username || parsed.password) return false;
  return parsed.pathname.startsWith(`/${cloud}/image/upload/`) || parsed.pathname.startsWith(`/${cloud}/video/upload/`);
}

/** Uploaded public ids live in the configured folder. */
export function isOwnPublicId(publicId: string): boolean {
  const folder = config().cloudinaryFolder;
  return publicId.startsWith(`${folder}/`) && !publicId.includes("..");
}
