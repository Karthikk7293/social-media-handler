"use client";

import { AlignLeft, ExternalLink } from "lucide-react";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import { postTargets, type TargetLabel } from "@/lib/posts/targets";
import { effectiveText } from "@/lib/posts/validate";
import type { Post } from "@/lib/types";
import { AccountChips, formatHandle, type AccountLabel } from "./account-chips";
import { FormatBadges } from "./format-badge";
import { LocalTime } from "./local-time";
import { MediaThumb } from "./media-thumb";
import { PostActions } from "./post-actions";
import { ResultLabel, StatusBadge, statusLabel } from "./status-badge";

/** The words a row leads with: the shared text, else the first platform's own text or title. */
function excerptOf(post: Post): string {
  const shared = post.text.trim();
  if (shared) return shared;
  for (const platform of post.platforms) {
    const own = effectiveText(post, platform).trim() || post.overrides[platform]?.title?.trim();
    if (own) return own;
  }
  return post.media.length > 0 ? `${post.media.length === 1 ? "One" : post.media.length} media ${post.media.length === 1 ? "item" : "items"}, no text` : "Empty post";
}

function shorten(text: string, max = 60): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/** Only http(s) links from the platforms are rendered as links. */
function safeUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Latest time an account reported, for when a post failed. */
function lastResultAt(post: Post): string {
  let latest: string | null = null;
  for (const result of Object.values(post.results)) {
    if (result?.at && (!latest || result.at > latest)) latest = result.at;
  }
  return latest ?? post.updatedAt;
}

function TimeLine({ post }: { post: Post }) {
  switch (post.status) {
    case "scheduled":
      return post.scheduledAt ? (
        <>
          Scheduled for <LocalTime iso={post.scheduledAt} style="weekday-datetime" />
        </>
      ) : (
        <>Scheduled</>
      );
    case "publishing":
      return <>Publishing now…</>;
    case "published":
    case "partial":
      return post.publishedAt ? (
        <>
          Published <LocalTime iso={post.publishedAt} style="weekday-datetime" />
        </>
      ) : (
        <>Published</>
      );
    case "failed":
      return (
        <>
          Failed <LocalTime iso={lastResultAt(post)} style="weekday-datetime" />
        </>
      );
    case "draft":
      return post.scheduledAt ? (
        <>
          Draft · planned for <LocalTime iso={post.scheduledAt} style="weekday-datetime" />
        </>
      ) : (
        <>Draft · no time set</>
      );
  }
}

function TargetResultItem({ target }: { target: TargetLabel }) {
  const { result, platform } = target;
  const name = PLATFORM_INFO[platform].name;
  const handle = formatHandle(target.handle);
  const url = safeUrl(result?.url);
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <PlatformIcon platform={platform} size={16} />
      <span className="min-w-0 truncate text-xs font-medium text-ink">
        {target.name}
        {handle ? <span className="font-normal text-ink-2"> {handle}</span> : null}
      </span>
      {result ? <ResultLabel status={result.status} /> : <span className="text-xs text-ink-2">Not attempted</span>}
      {url && result?.status === "published" ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded text-xs font-medium text-accent-text underline-offset-2 hover:underline"
        >
          View post
          <span className="sr-only">
            {" "}
            on {target.name}&apos;s {name} (opens in a new tab)
          </span>
          <ExternalLink aria-hidden className="size-3" />
        </a>
      ) : null}
      {result?.status === "failed" && result.error ? (
        <p className="basis-full text-xs leading-relaxed break-words text-ink-2">{result.error}</p>
      ) : null}
    </li>
  );
}

export function PostRow({ post, accounts }: { post: Post; accounts: readonly AccountLabel[] }) {
  const targets = postTargets(post, accounts);
  const excerpt = excerptOf(post);
  const label = shorten(excerpt);
  const first = post.media[0];
  const extra = post.media.length - 1;
  const showResults = post.status === "published" || post.status === "partial" || post.status === "failed";

  return (
    <article aria-label={`${statusLabel(post.status)} post: ${label}`} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4">
      <div className="flex min-w-0 flex-1 gap-3 sm:gap-4">
        <div className="relative shrink-0">
          {first ? (
            <MediaThumb item={first} className="size-14 sm:size-16" />
          ) : (
            <div className="flex size-14 items-center justify-center rounded-lg bg-surface-2 text-ink-3 sm:size-16" role="img" aria-label="Text only">
              <AlignLeft aria-hidden className="size-5" />
            </div>
          )}
          {extra > 0 ? (
            <span className="absolute top-1 right-1 rounded bg-black/70 px-1 text-[10px] font-medium text-white">
              <span aria-hidden>+{extra}</span>
              <span className="sr-only">and {extra} more media</span>
            </span>
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusBadge status={post.status} />
            <FormatBadges post={post} />
            <p className="text-xs text-ink-2">
              <TimeLine post={post} />
            </p>
          </div>
          <p className="mt-1.5 line-clamp-2 text-sm break-words text-ink">{excerpt}</p>

          {showResults && targets.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1.5" aria-label="Result on each account">
              {targets.map((target) => (
                <TargetResultItem key={target.id} target={target} />
              ))}
            </ul>
          ) : targets.length > 0 ? (
            <AccountChips targets={targets} className="mt-2.5" />
          ) : null}
        </div>
      </div>

      <PostActions post={post} accounts={accounts} label={label} className="sm:max-w-[16rem] sm:shrink-0 sm:justify-end" />
    </article>
  );
}
