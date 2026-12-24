"use client";

import type { MediaKind } from "@/lib/media/limits";
import type { MediaItem } from "@/lib/types";

/**
 * Browser-side upload: ask our server to sign the upload, then send the file
 * straight to Cloudinary's upload API with progress. The file never passes
 * through this app's server.
 */

interface SignedUpload {
  uploadUrl: string;
  apiKey: string;
  params: Record<string, string | number>;
  signature: string;
}

interface CloudinaryResponse {
  secure_url?: string;
  public_id?: string;
  width?: number;
  height?: number;
  bytes?: number;
  duration?: number;
  format?: string;
  resource_type?: string;
  error?: { message?: string };
}

export class UploadError extends Error {}

async function sign(kind: MediaKind, signal: AbortSignal): Promise<SignedUpload> {
  const res = await fetch("/api/media/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind }),
    signal,
  });
  const body = (await res.json().catch(() => null)) as (SignedUpload & { error?: string }) | null;
  if (!res.ok || !body || body.error) throw new UploadError(body?.error ?? `Couldn't start the upload (${res.status}).`);
  return body;
}

function positive(value: number | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** Uploads one file; resolves with the stored media item. Abort with `signal`. */
export async function uploadToCloudinary(
  file: File,
  kind: MediaKind,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<MediaItem> {
  const signed = await sign(kind, signal);

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", signed.apiKey);
  for (const [key, value] of Object.entries(signed.params)) form.append(key, String(value));
  form.append("signature", signed.signature);

  const response = await new Promise<CloudinaryResponse>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", signed.uploadUrl);
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onload = () => {
      const body = (xhr.response ?? {}) as CloudinaryResponse;
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new UploadError(body.error?.message ?? `Cloudinary refused the upload (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new UploadError("The upload failed. Check your connection and try again."));
    xhr.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(form);
  });

  if (!response.secure_url || !response.public_id) throw new UploadError("Cloudinary didn't return the file's address.");
  onProgress(100);
  return {
    url: response.secure_url,
    publicId: response.public_id,
    type: response.resource_type === "video" ? "video" : "image",
    width: positive(response.width),
    height: positive(response.height),
    bytes: positive(response.bytes),
    durationSec: positive(response.duration),
    format: response.format ?? null,
  };
}

/** A local-only media item for the demo (object URL, nothing uploaded). */
export function localMediaItem(file: File, kind: MediaKind, objectUrl: string): MediaItem {
  const ext = file.name.includes(".") ? (file.name.split(".").pop()?.toLowerCase().slice(0, 8) ?? null) : null;
  return { url: objectUrl, publicId: null, type: kind, width: null, height: null, bytes: file.size, durationSec: null, format: ext };
}

/**
 * Reads a local file's size and length in the browser (the demo doesn't
 * upload, so Cloudinary can't report them). Lets the Story, Reel and Short
 * checks work in the demo too. Resolves with nulls when the browser can't tell.
 */
export function probeLocalMedia(
  kind: MediaKind,
  objectUrl: string,
): Promise<Pick<MediaItem, "width" | "height" | "durationSec">> {
  const unknown = { width: null, height: null, durationSec: null };
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(unknown), 10_000);
    const done = (value: Pick<MediaItem, "width" | "height" | "durationSec">) => {
      window.clearTimeout(timer);
      resolve(value);
    };
    if (kind === "image") {
      const img = new Image();
      img.onload = () => done({ width: positive(img.naturalWidth), height: positive(img.naturalHeight), durationSec: null });
      img.onerror = () => done(unknown);
      img.src = objectUrl;
      return;
    }
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () =>
      done({ width: positive(video.videoWidth), height: positive(video.videoHeight), durationSec: positive(video.duration) });
    video.onerror = () => done(unknown);
    video.src = objectUrl;
  });
}
