"use client";

import { useState } from "react";
import { PlatformIcon } from "@/components/ui/platform-icon";
import type { Platform } from "@/lib/types";
import { cn } from "@/lib/utils";
import { initials } from "./model";

/**
 * The person's picture, or their initials when there's none (or it fails to
 * load: platform avatar links expire). Optionally badged with the platform
 * mark, which also names the platform for screen readers.
 */
export function AuthorAvatar({
  name,
  url,
  platform,
  size = 40,
  showPlatform = false,
  className,
}: {
  name: string;
  url: string | null;
  platform: Platform;
  size?: number;
  showPlatform?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = url !== null && !failed;

  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      {showImage ? (
        // Platform avatar hosts vary (and include ones next/image isn't set up for), so a plain img it is.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="size-full rounded-full bg-surface-3 object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="flex size-full items-center justify-center rounded-full bg-surface-3 font-semibold text-ink-2 select-none"
          style={{ fontSize: Math.max(11, Math.round(size * 0.36)) }}
        >
          {initials(name)}
        </span>
      )}
      {showPlatform ? (
        <PlatformIcon
          platform={platform}
          size={Math.round(size * 0.42)}
          className="absolute -right-1 -bottom-1 rounded-[5px] ring-2 ring-surface"
        />
      ) : null}
    </span>
  );
}
