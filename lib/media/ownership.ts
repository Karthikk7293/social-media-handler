/**
 * Which Cloudinary uploads belong to which workspace. Pure (no config, no
 * Next.js), so the rules are unit-tested; server/services/media.ts feeds
 * them the configured cloud and folder.
 *
 * Each workspace uploads into its own folder, `${CLOUDINARY_FOLDER}/${workspaceId}`.
 * Cloudinary puts the folder at the start of the public id (fixed folder
 * mode, and dynamic mode when `folder` is sent), so a public id and its
 * delivery URL say which workspace uploaded the file. A post may only use
 * media from its own workspace's folder, so a crafted request can't point
 * a post at another workspace's files, or make the platforms fetch an
 * arbitrary URL.
 */

export interface MediaLocation {
  /** CLOUDINARY_CLOUD_NAME. */
  cloudName: string;
  /** The workspace's folder, from workspaceMediaFolder(). */
  folder: string;
}

/** `${base}/${workspaceId}`, without stray slashes. */
export function workspaceMediaFolder(baseFolder: string, workspaceId: string): string {
  const base = baseFolder.replace(/^\/+|\/+$/g, "");
  const id = workspaceId.replace(/^\/+|\/+$/g, "");
  if (!id || id.includes("/") || id.includes("..")) throw new Error("Invalid workspace id for a media folder");
  return base ? `${base}/${id}` : id;
}

/** The public id is inside `folder` (not the folder itself, no `..` tricks). */
export function isPublicIdInFolder(publicId: string, folder: string): boolean {
  if (!folder || !publicId.startsWith(`${folder}/`)) return false;
  const rest = publicId.slice(folder.length + 1);
  return rest !== "" && !publicId.includes("..") && !publicId.includes("//") && !publicId.includes("\\");
}

/**
 * The public id a delivery URL serves, when the URL is a plain https
 * delivery URL of `cloudName` for `type` (image or video):
 * https://res.cloudinary.com/<cloud>/<type>/upload/[v<version>/]<public id>.<ext>.
 * Null for anything else (another host or cloud, credentials, a port,
 * transformations, query strings).
 */
export function publicIdOfDeliveryUrl(url: string, cloudName: string, type: "image" | "video"): string | null {
  if (!cloudName) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com" || parsed.port !== "") return null;
  if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;

  const prefix = `/${cloudName}/${type}/upload/`;
  let path: string;
  try {
    path = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }
  if (!path.startsWith(prefix)) return null;
  const rest = path.slice(prefix.length).replace(/^v\d+\//, "");
  // Strip the file extension Cloudinary adds to the delivery URL.
  const dot = rest.lastIndexOf(".");
  const slash = rest.lastIndexOf("/");
  const publicId = dot > slash ? rest.slice(0, dot) : rest;
  return publicId === "" ? null : publicId;
}

/** The delivery URL is one of this workspace's uploads. */
export function isDeliveryUrlInFolder(url: string, location: MediaLocation): boolean {
  return (["image", "video"] as const).some((type) => {
    const publicId = publicIdOfDeliveryUrl(url, location.cloudName, type);
    return publicId !== null && isPublicIdInFolder(publicId, location.folder);
  });
}

/**
 * A media item a post may carry: its public id is in the workspace's folder,
 * and its URL is the delivery URL of that same upload, of the same type.
 */
export function isWorkspaceMediaItem(
  item: { url: string; publicId: string | null; type: "image" | "video" },
  location: MediaLocation,
): boolean {
  if (!item.publicId || !isPublicIdInFolder(item.publicId, location.folder)) return false;
  return publicIdOfDeliveryUrl(item.url, location.cloudName, item.type) === item.publicId;
}
