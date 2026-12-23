import type { Platform } from "@/lib/types";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import { cn } from "@/lib/utils";

/**
 * Simple platform marks. Identity is carried by the mark and the platform's
 * name together, never by color alone. Brand color lives only here, not in
 * chart marks.
 */
const BRAND_BG: Record<Platform, string> = {
  instagram: "bg-[linear-gradient(45deg,#f58529,#dd2a7b_55%,#8134af)]",
  facebook: "bg-[#1877f2]",
  youtube: "bg-[#ff0000]",
  x: "bg-[#0f1419] dark:bg-[#2f3336]",
};

function Glyph({ platform }: { platform: Platform }) {
  switch (platform) {
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-[62%]">
          <rect x="4" y="4" width="16" height="16" rx="4.5" />
          <circle cx="12" cy="12" r="3.6" />
          <circle cx="16.9" cy="7.1" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "facebook":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-[62%]">
          <path d="M13.4 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.5-1.5h1.6V4.3c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.7v3h2.6V21h3.1z" />
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-[58%]">
          <path d="M9.5 7.5v9l7.5-4.5z" />
        </svg>
      );
    case "x":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-[54%]">
          <path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z" />
        </svg>
      );
  }
}

export function PlatformIcon({ platform, size = 20, className }: { platform: Platform; size?: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={PLATFORM_INFO[platform].name}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-md text-white", BRAND_BG[platform], className)}
      style={{ width: size, height: size }}
    >
      <Glyph platform={platform} />
    </span>
  );
}

/** Icon + name, the standard way to label a platform in rows and legends. */
export function PlatformLabel({ platform, className }: { platform: Platform; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-sm text-ink", className)}>
      <PlatformIcon platform={platform} size={18} />
      {PLATFORM_INFO[platform].name}
    </span>
  );
}
