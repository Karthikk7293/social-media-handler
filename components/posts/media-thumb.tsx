/* eslint-disable @next/next/no-img-element -- previews include local blob: URLs and arbitrary-size Cloudinary media; next/image can't load blob: URLs. */
import { Film, Leaf } from "lucide-react";
import { isDemoMediaUrl } from "@/server/demo/posts";
import type { MediaItem } from "@/lib/types";
import { cn } from "@/lib/utils";

/** "demo:monstera-leaf.jpg" -> "Monstera leaf". */
function demoLabel(url: string): string {
  const name = url.slice("demo:".length).replace(/\.[a-z0-9]+$/i, "").replace(/-/g, " ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function formatDuration(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * One media item as a thumbnail: the image, a muted video frame, or for demo
 * media a labelled placeholder (demo posts don't load real files).
 */
export function MediaThumb({
  item,
  className,
  rounded = true,
  showVideoBadge = true,
}: {
  item: Pick<MediaItem, "url" | "type" | "durationSec">;
  className?: string;
  rounded?: boolean;
  showVideoBadge?: boolean;
}) {
  const base = cn("relative overflow-hidden bg-surface-2", rounded && "rounded-lg", className);
  const badge =
    item.type === "video" && showVideoBadge ? (
      <span className="absolute bottom-1 left-1 inline-flex items-center gap-1 rounded bg-black/70 px-1 py-0.5 text-[10px] font-medium text-white">
        <Film aria-hidden className="size-3" />
        {item.durationSec ? formatDuration(item.durationSec) : "Video"}
      </span>
    ) : null;

  if (isDemoMediaUrl(item.url)) {
    const label = demoLabel(item.url);
    return (
      <div
        className={cn(base, "flex flex-col items-center justify-center gap-1 bg-[linear-gradient(135deg,var(--good-soft),var(--surface-3))] p-2 text-center")}
        role="img"
        aria-label={`Sample ${item.type}: ${label}`}
      >
        <Leaf aria-hidden className="size-5 text-good" />
        <span className="line-clamp-2 text-[10px] leading-tight text-ink-2">{label}</span>
        {badge}
      </div>
    );
  }

  return (
    <div className={base}>
      {item.type === "video" ? (
        <video src={item.url} muted playsInline preload="metadata" className="size-full object-cover" aria-label="Video" />
      ) : (
        <img src={item.url} alt="" className="size-full object-cover" loading="lazy" decoding="async" />
      )}
      {badge}
    </div>
  );
}
