import { PlatformIcon } from "@/components/ui/platform-icon";
import type { TargetLabel } from "@/lib/posts/targets";
import type { AccountId } from "@/lib/types";
import { cn } from "@/lib/utils";

/** What the posts list needs to know about an account to name it. */
export interface AccountLabel {
  id: AccountId;
  name: string;
  handle: string | null;
}

export function formatHandle(handle: string | null): string | null {
  return handle ? `@${handle.replace(/^@/, "")}` : null;
}

/** The accounts a post goes to: platform mark + account name (+ handle), compact and wrapping. */
export function AccountChips({ targets, className }: { targets: readonly TargetLabel[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-1.5", className)} aria-label="Posts to">
      {targets.map((target) => {
        const handle = formatHandle(target.handle);
        return (
          <li
            key={target.id}
            className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-line bg-surface py-0.5 pr-2 pl-0.5 text-xs text-ink"
          >
            <PlatformIcon platform={target.platform} size={16} className="rounded-full" />
            <span className="truncate">
              {target.name}
              {handle ? <span className="text-ink-2"> {handle}</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
