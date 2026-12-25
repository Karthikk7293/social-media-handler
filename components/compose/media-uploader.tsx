"use client";

import { ArrowLeft, ArrowRight, CircleAlert, ImagePlus, LoaderCircle, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { DemoBadge } from "@/components/ui/demo-badge";
import { MediaThumb } from "@/components/posts/media-thumb";
import { checkMediaFile, MAX_MEDIA_PER_POST, MEDIA_ACCEPT, MEDIA_RULES, mediaKindOf } from "@/lib/media/limits";
import type { MediaItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { ComposerMedia } from "./types";
import { localMediaItem, probeLocalMedia, uploadToCloudinary } from "./upload";

function fromStored(item: MediaItem, index: number): ComposerMedia {
  return {
    key: `stored-${index}-${item.publicId ?? item.url}`,
    name: item.publicId?.split("/").pop() ?? `Media ${index + 1}`,
    type: item.type,
    previewUrl: item.url,
    state: "ready",
    progress: 100,
    error: null,
    item,
  };
}

/**
 * The composer's media list. With uploads on, each file is signed by our
 * server and sent straight to Cloudinary with progress; otherwise files are
 * previewed from object URLs and never leave the browser.
 */
export function useMediaList(initial: MediaItem[], uploads: boolean) {
  const [media, setMedia] = useState<ComposerMedia[]>(() => initial.map(fromStored));
  const controllers = useRef(new Map<string, AbortController>());
  const objectUrls = useRef(new Map<string, string>());

  useEffect(() => {
    const ctrls = controllers.current;
    const urls = objectUrls.current;
    return () => {
      for (const c of ctrls.values()) c.abort();
      for (const url of urls.values()) URL.revokeObjectURL(url);
    };
  }, []);

  const update = (key: string, patch: Partial<ComposerMedia>) =>
    setMedia((list) => list.map((m) => (m.key === key ? { ...m, ...patch } : m)));

  function add(files: File[]) {
    const room = MAX_MEDIA_PER_POST - media.length;
    if (room <= 0) {
      toast.error(`A post can have up to ${MAX_MEDIA_PER_POST} media items.`);
      return;
    }
    if (files.length > room) toast.error(`Only the first ${room} ${room === 1 ? "file was" : "files were"} added: a post can have up to ${MAX_MEDIA_PER_POST}.`);

    const added: ComposerMedia[] = [];
    for (const file of files.slice(0, room)) {
      const problem = checkMediaFile(file);
      const kind = mediaKindOf(file.type);
      if (problem || !kind) {
        toast.error(problem ?? `${file.name} isn't a supported file.`);
        continue;
      }
      const key = crypto.randomUUID();
      const objectUrl = URL.createObjectURL(file);
      objectUrls.current.set(key, objectUrl);

      if (!uploads) {
        const item = localMediaItem(file, kind, objectUrl);
        added.push({ key, name: file.name, type: kind, previewUrl: objectUrl, state: "local", progress: 100, error: null, item });
        // Size and length for the format checks (Stories, Reels, Shorts), read in the browser.
        void probeLocalMedia(kind, objectUrl).then((probed) => update(key, { item: { ...item, ...probed } }));
        continue;
      }

      added.push({ key, name: file.name, type: kind, previewUrl: objectUrl, state: "uploading", progress: 0, error: null, item: null });
      const controller = new AbortController();
      controllers.current.set(key, controller);
      uploadToCloudinary(file, kind, (progress) => update(key, { progress }), controller.signal)
        .then((item) => update(key, { state: "ready", progress: 100, item }))
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          const message = err instanceof Error ? err.message : "The upload failed.";
          update(key, { state: "error", error: message });
          toast.error(`${file.name}: ${message}`);
        })
        .finally(() => controllers.current.delete(key));
    }
    if (added.length > 0) setMedia((list) => [...list, ...added]);
  }

  function remove(key: string) {
    controllers.current.get(key)?.abort();
    controllers.current.delete(key);
    const url = objectUrls.current.get(key);
    if (url) {
      URL.revokeObjectURL(url);
      objectUrls.current.delete(key);
    }
    setMedia((list) => list.filter((m) => m.key !== key));
  }

  function move(key: string, delta: -1 | 1) {
    setMedia((list) => {
      const i = list.findIndex((m) => m.key === key);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  return { media, add, remove, move };
}

const mb = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`;

export function MediaUploader({
  media,
  onAdd,
  onRemove,
  onMove,
  uploads,
  demo,
  visitor,
  canSetup,
  problems,
}: {
  media: ComposerMedia[];
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
  onMove: (key: string, delta: -1 | 1) => void;
  uploads: boolean;
  demo: boolean;
  /** A visitor trying the demo of a live app (sign in, rather than add keys). */
  visitor: boolean;
  /** The viewer can open Setup (admins); members get an explanation without a link. */
  canSetup: boolean;
  /** Media problems from validation, shown under the list. */
  problems: string[];
}) {
  const [dragging, setDragging] = useState(false);
  const full = media.length >= MAX_MEDIA_PER_POST;

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (full) return;
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) onAdd(files);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-ink">Media</h3>
        <span className="text-xs text-ink-2">
          {media.length} / {MAX_MEDIA_PER_POST}
        </span>
        {!uploads ? (
          <DemoBadge
            href={visitor ? "/login" : demo ? "/setup#auth" : canSetup ? "/setup#media" : null}
            reason={
              visitor
                ? "Sample workspace: files stay in your browser for the preview and aren't uploaded anywhere. Sign in to upload your own."
                : demo
                  ? "Demo workspace: files stay in your browser for the preview and aren't uploaded anywhere."
                  : canSetup
                    ? "Files stay in your browser for the preview. Uploads are stored once the Cloudinary keys (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are added."
                    : "Files stay in your browser for the preview. Uploads aren't turned on for this app yet."
            }
          />
        ) : null}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!full) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors",
          dragging ? "border-accent bg-accent-soft" : "border-line bg-surface-2/50",
          full && "opacity-60",
        )}
      >
        <ImagePlus aria-hidden className="size-6 text-ink-3" />
        <p className="text-sm text-ink">
          Drag images or a video here, or{" "}
          <label
            className={cn(
              "cursor-pointer font-medium text-accent-text underline underline-offset-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent",
              full && "pointer-events-none",
            )}
          >
            choose files
            <input
              type="file"
              multiple
              accept={MEDIA_ACCEPT}
              disabled={full}
              className="sr-only"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length > 0) onAdd(files);
              }}
            />
          </label>
        </p>
        <p className="text-xs text-ink-2">
          JPG, PNG or WebP up to {mb(MEDIA_RULES.image.maxBytes)}; MP4 or MOV up to {mb(MEDIA_RULES.video.maxBytes)}.
        </p>
        {!uploads && !demo ? (
          <p className="text-xs font-medium text-bad">Posts with media can&apos;t be saved until Cloudinary is set up.</p>
        ) : null}
      </div>

      {media.length > 0 ? (
        <ol className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5" aria-label="Attached media, in posting order">
          {media.map((m, i) => (
            <li key={m.key} className="group relative">
              <MediaThumb
                item={{ url: m.previewUrl, type: m.type, durationSec: m.item?.durationSec ?? null }}
                className={cn("aspect-square w-full", m.state === "error" && "opacity-40")}
              />
              <span className="absolute top-1 left-1 rounded bg-black/70 px-1.5 text-[11px] font-medium text-white">{i + 1}</span>
              <button
                type="button"
                onClick={() => onRemove(m.key)}
                className="absolute top-1 right-1 rounded-full bg-black/70 p-1 text-white hover:bg-black"
                aria-label={`Remove ${m.name}`}
              >
                <X className="size-3.5" />
              </button>
              {m.state === "uploading" ? (
                <div className="absolute inset-x-1 bottom-1 flex items-center gap-1 rounded bg-black/70 px-1.5 py-1 text-[11px] text-white">
                  <LoaderCircle aria-hidden className="size-3 animate-spin" />
                  <div
                    role="progressbar"
                    aria-label={`Uploading ${m.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={m.progress}
                    className="h-1 flex-1 overflow-hidden rounded bg-white/30"
                  >
                    <div className="h-full bg-white" style={{ width: `${m.progress}%` }} />
                  </div>
                  {m.progress}%
                </div>
              ) : null}
              {m.state === "error" ? (
                <p className="mt-1 flex items-start gap-1 text-[11px] leading-tight text-bad">
                  <CircleAlert aria-hidden className="size-3 shrink-0" />
                  Upload failed: remove and try again.
                </p>
              ) : null}
              {media.length > 1 ? (
                <div className="mt-1 flex justify-center gap-1">
                  <button
                    type="button"
                    onClick={() => onMove(m.key, -1)}
                    disabled={i === 0}
                    className="rounded p-1 text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-30"
                    aria-label={`Move ${m.name} earlier`}
                  >
                    <ArrowLeft className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMove(m.key, 1)}
                    disabled={i === media.length - 1}
                    className="rounded p-1 text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-30"
                    aria-label={`Move ${m.name} later`}
                  >
                    <ArrowRight className="size-3.5" />
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}

      <div aria-live="polite">
        {problems.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {problems.map((p) => (
              <li key={p} className="flex items-start gap-1.5 text-xs text-bad">
                <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
                {p}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
