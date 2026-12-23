import Image from "next/image";
import { CircleAlert, ExternalLink, Eye, Heart, MessageCircle, Repeat2 } from "lucide-react";
import type { ReactNode } from "react";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import { formatCompact, formatDayLong } from "@/lib/format";
import type { AccountId, Platform, TopPost } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PlatformIcon } from "@/components/ui/platform-icon";

function Stat({ icon, value, label }: { icon: ReactNode; value: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {icon}
      <span className="tabular text-ink">{formatCompact(value)}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

function nouns(platform: Platform) {
  if (platform === "x") return { comments: "replies", shares: "reposts" };
  return { comments: "comments", shares: "shares" };
}

export interface TopPostsListProps {
  posts: TopPost[];
  errors?: { accountId: AccountId; platform: Platform; accountName: string; message: string }[];
  /** Accounts whose posts are demo posts. */
  demoAccounts?: AccountId[];
  /** Tag each demo post (when the list mixes live and demo posts). */
  markDemo?: boolean;
  /** Names to show beside each post when the list spans several accounts. */
  accountNames?: Record<AccountId, string>;
}

/**
 * The best recent posts, highest engagement first. An account whose API
 * failed gets an inline error instead of failing the page.
 */
export function TopPostsList({ posts, errors = [], demoAccounts = [], markDemo = false, accountNames }: TopPostsListProps) {
  return (
    <div className="flex flex-col gap-3">
      {errors.map((e) => (
        <p key={e.accountId} role="alert" className="flex items-start gap-2 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            Couldn&apos;t load posts for {e.accountName} ({PLATFORM_INFO[e.platform].name}): {e.message}
          </span>
        </p>
      ))}
      {posts.length === 0 ? (
        errors.length === 0 ? (
          <EmptyState title="No posts yet" description="Your best recent posts show up here once you've published a few." className="py-8" />
        ) : null
      ) : (
        <ol className="flex flex-col">
          {posts.map((post) => {
            const name = PLATFORM_INFO[post.platform].name;
            const n = nouns(post.platform);
            const account = accountNames?.[post.accountId];
            return (
              <li key={`${post.accountId}:${post.id}`} className="flex gap-3 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0">
                {post.thumbnailUrl ? (
                  <Image
                    src={post.thumbnailUrl}
                    alt=""
                    width={48}
                    height={48}
                    unoptimized
                    className="size-12 shrink-0 rounded-lg border border-line object-cover"
                  />
                ) : (
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-surface-2">
                    <PlatformIcon platform={post.platform} size={24} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm text-ink">{post.text.trim() || "(No caption)"}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      {post.thumbnailUrl ? <PlatformIcon platform={post.platform} size={14} /> : <span className="sr-only">{name}, </span>}
                      {account ? <span className="max-w-[12rem] truncate">{account} ·</span> : null}
                      <time dateTime={post.publishedAt}>{formatDayLong(post.publishedAt.slice(0, 10))}</time>
                    </span>
                    {post.views !== null ? (
                      <Stat icon={<Eye aria-hidden className="size-3.5" />} value={post.views} label={PLATFORM_INFO[post.platform].viewNoun} />
                    ) : null}
                    <Stat icon={<Heart aria-hidden className="size-3.5" />} value={post.likes} label="likes" />
                    <Stat icon={<MessageCircle aria-hidden className="size-3.5" />} value={post.comments} label={n.comments} />
                    {post.shares !== null ? <Stat icon={<Repeat2 aria-hidden className="size-3.5" />} value={post.shares} label={n.shares} /> : null}
                    {markDemo && demoAccounts.includes(post.accountId) ? <Badge tone="warn">Demo</Badge> : null}
                    {post.url ? (
                      <a
                        href={post.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline"
                      >
                        Open
                        <ExternalLink aria-hidden className="size-3.5" />
                        <span className="sr-only"> this post on {name} (opens in a new tab)</span>
                      </a>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** Placeholder rows while top posts stream in. */
export function TopPostsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading top posts" className="flex flex-col">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-3 border-t border-line py-3 first:border-t-0 first:pt-0">
          <span className="size-12 shrink-0 animate-pulse rounded-lg bg-surface-2" />
          <span className="flex flex-1 flex-col gap-2 pt-1">
            <span className="h-3 w-4/5 animate-pulse rounded bg-surface-2" />
            <span className="h-3 w-2/5 animate-pulse rounded bg-surface-2" />
          </span>
        </div>
      ))}
    </div>
  );
}
