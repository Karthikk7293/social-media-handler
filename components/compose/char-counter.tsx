import { CircleAlert } from "lucide-react";
import { PlatformIcon } from "@/components/ui/platform-icon";
import type { CharStatus } from "@/lib/posts/validate";
import type { Platform } from "@/lib/types";
import { cn } from "@/lib/utils";

const fmt = new Intl.NumberFormat("en");

/** "128 / 280" for one platform; over the limit it says so in words, not just color. */
export function CharCounter({ platform, status, label }: { platform?: Platform; status: CharStatus; label?: string }) {
  const over = status.over > 0;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs tabular", over ? "font-medium text-bad" : "text-ink-2")}>
      {platform ? <PlatformIcon platform={platform} size={14} /> : null}
      {label ? <span>{label}</span> : null}
      <span>
        {fmt.format(status.count)} / {fmt.format(status.limit)}
      </span>
      {over ? (
        <span className="inline-flex items-center gap-0.5">
          <CircleAlert aria-hidden className="size-3.5" />
          {fmt.format(status.over)} over
        </span>
      ) : null}
    </span>
  );
}
