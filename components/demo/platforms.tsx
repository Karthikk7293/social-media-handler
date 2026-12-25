import { useId } from "react";

/** The four platforms Social Media Handler connects. */
export type Platform = "instagram" | "facebook" | "youtube" | "x";

export const PLATFORM_ORDER: readonly Platform[] = ["instagram", "facebook", "youtube", "x"];

/**
 * The demo's sample workspace: Lumen & Leaf, the fictional plant shop the landing page's
 * pictures use too. No real accounts.
 */
export const PLATFORMS: Record<Platform, { name: string; account: string }> = {
  instagram: { name: "Instagram", account: "@lumenandleaf" },
  facebook: { name: "Facebook", account: "Lumen & Leaf" },
  youtube: { name: "YouTube", account: "Lumen & Leaf" },
  x: { name: "X", account: "@lumenandleaf" },
};

/**
 * A platform's mark: a white glyph on the platform's colour. Simplified drawings that identify the
 * platform; brand colour appears only here, never on charts or text.
 */
export function PlatformIcon({
  platform,
  size = 20,
  className,
  title,
}: {
  platform: Platform;
  size?: number;
  className?: string;
  /** Give a title when the icon stands alone; leave it out when a visible name sits next to it. */
  title?: string;
}) {
  const gradient = useId();
  const label = title
    ? { role: "img" as const, "aria-label": title }
    : { "aria-hidden": true as const };
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} focusable="false" {...label}>
      {platform === "instagram" && (
        <>
          <defs>
            <linearGradient id={gradient} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#f9a03f" />
              <stop offset="0.5" stopColor="#e1306c" />
              <stop offset="1" stopColor="#8a3ab9" />
            </linearGradient>
          </defs>
          <rect width="24" height="24" rx="6" fill={`url(#${gradient})`} />
          <rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" strokeWidth="1.8" />
          <circle cx="15.9" cy="8.1" r="0.95" fill="#fff" />
        </>
      )}
      {platform === "facebook" && (
        <>
          <rect width="24" height="24" rx="6" fill="#1877f2" />
          <path
            d="M13.4 19.5v-6.2h2.1l.4-2.5h-2.5V9.3c0-.7.3-1.3 1.3-1.3h1.3V5.8a16 16 0 0 0-2-.1c-2 0-3.3 1.2-3.3 3.4v1.7H8.5v2.5h2.2v6.2z"
            fill="#fff"
          />
        </>
      )}
      {platform === "youtube" && (
        <>
          <rect width="24" height="24" rx="6" fill="#e62117" />
          <path d="M10 8.4v7.2l6.1-3.6z" fill="#fff" />
        </>
      )}
      {platform === "x" && (
        <>
          <rect x="0.5" y="0.5" width="23" height="23" rx="5.5" fill="#000" stroke="#3a4352" />
          <path d="M6.6 6.3h3l7.8 11.4h-3z" fill="#fff" />
          <path d="M17.2 6.3l-4.6 5.2M11.3 12.9l-4.5 4.8" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
