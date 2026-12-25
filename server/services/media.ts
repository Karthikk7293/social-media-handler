import "server-only";
import { createHash } from "node:crypto";
import { config, flags } from "../env";
import type { WorkspaceScope } from "../db/scope";
import { MEDIA_RULES, type MediaKind } from "../../lib/media/limits";
import {
  isDeliveryUrlInFolder,
  isPublicIdInFolder,
  isWorkspaceMediaItem,
  workspaceMediaFolder,
  type MediaLocation,
} from "../../lib/media/ownership";
import type { MediaItem } from "../../lib/types";

export { checkMediaFile, MAX_MEDIA_PER_POST, MEDIA_ACCEPT, MEDIA_RULES, mediaKindOf, type MediaKind } from "../../lib/media/limits";

/**
 * Signed uploads straight from the browser to Cloudinary. The server only
 * signs the upload parameters; the file never passes through this app, and
 * the API secret never leaves the server.
 *
 * Each workspace uploads into its own folder, `${CLOUDINARY_FOLDER}/${workspaceId}`
 * (lib/media/ownership.ts). The folder is part of the signed parameters, so
 * the browser can't change it, and a post may only use media from its own
 * workspace's folder.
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

/** The workspace's upload folder. */
export function mediaFolderOf(scope: WorkspaceScope): string {
  return workspaceMediaFolder(config().cloudinaryFolder, scope.workspaceId);
}

function locationOf(scope: WorkspaceScope): MediaLocation | null {
  const cloudName = config().cloudinaryCloudName;
  return cloudName ? { cloudName, folder: mediaFolderOf(scope) } : null;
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

/** Signs one upload of the given kind into the workspace's folder. Throws when Cloudinary isn't configured. */
export function createSignedUpload(scope: WorkspaceScope, kind: MediaKind, now: Date = new Date()): SignedUpload {
  const c = config();
  if (!flags.media() || !c.cloudinaryCloudName || !c.cloudinaryApiKey || !c.cloudinaryApiSecret) {
    throw new Error("Cloudinary isn't configured");
  }
  const params = {
    timestamp: Math.floor(now.getTime() / 1000),
    folder: mediaFolderOf(scope),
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
 * True when `url` is an https delivery URL of this workspace's uploads
 * (https://res.cloudinary.com/<cloud>/image|video/upload/[v…/]<folder>/<workspace>/…).
 * Posts only accept media from here, so a crafted request can't make the
 * platforms fetch arbitrary URLs or reuse another workspace's files.
 */
export function isOwnMediaUrl(scope: WorkspaceScope, url: string): boolean {
  const location = locationOf(scope);
  return location !== null && isDeliveryUrlInFolder(url, location);
}

/** The public id is in this workspace's upload folder. */
export function isOwnPublicId(scope: WorkspaceScope, publicId: string): boolean {
  return isPublicIdInFolder(publicId, mediaFolderOf(scope));
}

/** The item is one of this workspace's uploads: public id in its folder, and the URL delivers that same file. */
export function isOwnMediaItem(scope: WorkspaceScope, item: Pick<MediaItem, "url" | "publicId" | "type">): boolean {
  const location = locationOf(scope);
  return location !== null && isWorkspaceMediaItem(item, location);
}

/* ---------- Workspace deletion ---------- */

/** Cloudinary deletes at most 1000 files per call; this many calls per type is plenty for one workspace. */
const MAX_DELETE_ROUNDS = 25;

/**
 * Deletes every upload in the workspace's folder (images and videos, with
 * their derived versions), then the folder itself. Best effort: logs and
 * returns on failure, never throws, so deleting a workspace never stops
 * here. Cloudinary Admin API: DELETE /resources/:type/upload with `prefix`,
 * repeated with `next_cursor` while the response says `partial`.
 */
export async function deleteWorkspaceMedia(scope: WorkspaceScope): Promise<void> {
  const c = config();
  if (!c.cloudinaryCloudName || !c.cloudinaryApiKey || !c.cloudinaryApiSecret) return;

  let folder: string;
  try {
    folder = mediaFolderOf(scope);
  } catch (err) {
    console.warn("[media] no upload folder for this workspace", err instanceof Error ? err.message : err);
    return;
  }
  const base = `https://api.cloudinary.com/v1_1/${encodeURIComponent(c.cloudinaryCloudName)}`;
  const authorization = `Basic ${Buffer.from(`${c.cloudinaryApiKey}:${c.cloudinaryApiSecret}`).toString("base64")}`;

  for (const type of ["image", "video"] as const) {
    try {
      let cursor: string | null = null;
      for (let round = 0; round < MAX_DELETE_ROUNDS; round++) {
        const body = new URLSearchParams({ prefix: `${folder}/` });
        if (cursor) body.set("next_cursor", cursor);
        const res = await fetch(`${base}/resources/${type}/upload`, {
          method: "DELETE",
          headers: { Authorization: authorization, "Content-Type": "application/x-www-form-urlencoded" },
          body,
          signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok) {
          console.warn(`[media] Cloudinary refused to delete the workspace's ${type}s (${res.status})`);
          break;
        }
        const json = (await res.json().catch(() => ({}))) as { partial?: boolean; next_cursor?: string };
        if (!json.partial || !json.next_cursor) break;
        cursor = json.next_cursor;
      }
    } catch (err) {
      console.warn(`[media] could not delete the workspace's ${type}s`, err instanceof Error ? err.message : err);
    }
  }

  // A folder can only be deleted once it's empty; if anything is left, the folder stays.
  try {
    const path = folder.split("/").map(encodeURIComponent).join("/");
    const res = await fetch(`${base}/folders/${path}`, {
      method: "DELETE",
      headers: { Authorization: authorization },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok && res.status !== 404) console.warn(`[media] could not delete the workspace's upload folder (${res.status})`);
  } catch (err) {
    console.warn("[media] could not delete the workspace's upload folder", err instanceof Error ? err.message : err);
  }
}
