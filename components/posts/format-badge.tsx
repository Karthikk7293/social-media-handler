import { Clapperboard, Smartphone, type LucideIcon } from "lucide-react";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import { specialFormats, type PostFormatTag } from "@/lib/posts/formats";
import type { Post } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICON: Record<PostFormatTag["format"], LucideIcon> = {
  story: Smartphone,
  reel: Clapperboard,
  short: Clapperboard,
};

/** "Instagram Story, Facebook Story", for screen readers and tooltips. */
export function formatsText(post: Pick<Post, "platforms" | "overrides">): string {
  return specialFormats(post)
    .map((tag) => `${PLATFORM_INFO[tag.platform].name} ${tag.label}`)
    .join(", ");
}

/**
 * Small badges for platforms that don't get a regular post (Story, Reel,
 * Short). Nothing for posts in the default format. Compact badges show each
 * label once; full ones name the platform with its mark.
 */
export function FormatBadges({
  post,
  compact = false,
  className,
}: {
  post: Pick<Post, "platforms" | "overrides">;
  compact?: boolean;
  className?: string;
}) {
  const tags = specialFormats(post);
  if (tags.length === 0) return null;
  const shown = compact ? tags.filter((tag, i) => tags.findIndex((t) => t.label === tag.label) === i) : tags;

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1", className)} title={formatsText(post)}>
      {shown.map((tag) => {
        const Icon = ICON[tag.format];
        return (
          <span
            key={compact ? tag.label : `${tag.platform}-${tag.format}`}
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface-2 font-medium text-ink-2",
              compact ? "px-1.5 text-[10px] leading-4" : "py-0.5 pr-2 pl-1 text-xs",
            )}
          >
            {compact ? (
              <Icon aria-hidden className="size-2.5" />
            ) : (
              <PlatformIcon platform={tag.platform} size={14} className="rounded-full" />
            )}
            {/* The platform mark is labelled, so this reads "Instagram Story". */}
            {tag.label}
          </span>
        );
      })}
    </span>
  );
}
