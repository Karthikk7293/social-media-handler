"use client";

import Link from "next/link";
import type { DragEvent } from "react";
import { FormatBadges, formatsText } from "@/components/posts/format-badge";
import { formatLocal } from "@/components/posts/local-time";
import { StatusBadge, statusLabel } from "@/components/posts/status-badge";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { PLATFORM_INFO, PLATFORMS } from "@/lib/platforms/meta";
import { postCalendarTime } from "@/lib/posts/calendar";
import { postTargets, type TargetLabel } from "@/lib/posts/targets";
import type { ConnectedAccountView, Platform, Post } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Drag payload type for a post id (lowercase: dataTransfer.types is lowercased). */
export const POST_ID_MIME = "application/x-smh-post-id";

/** Only drafts and scheduled posts can move to another day. */
export function isMovable(post: Pick<Post, "status" | "scheduledAt">): boolean {
  return (post.status === "draft" || post.status === "scheduled") && post.scheduledAt !== null;
}

/** The words to show for a post: shared text, else a platform's own text or title. */
export function postExcerpt(post: Pick<Post, "text" | "overrides">): string {
  const candidates = [post.text, ...PLATFORMS.flatMap((p) => [post.overrides[p]?.text, post.overrides[p]?.title])];
  const text = candidates.find((t) => typeof t === "string" && t.trim() !== "");
  return text ? text.replace(/\s+/g, " ").trim() : "(No text)";
}

/** What the calendar needs to know about an account (real or demo). */
export type AccountLabel = Pick<ConnectedAccountView, "id" | "name" | "handle">;

/** "Instagram (Lumen & Leaf, Leaf Studio), X (Lumen & Leaf)"; platform names when no targets are known. */
function targetsText(platforms: readonly Platform[], targets: readonly TargetLabel[]): string {
  if (platforms.length === 0) return "no platforms";
  return platforms
    .map((p) => {
      const names = targets.filter((t) => t.platform === p).map((t) => t.name);
      return names.length > 0 ? `${PLATFORM_INFO[p].name} (${names.join(", ")})` : PLATFORM_INFO[p].name;
    })
    .join(", ");
}

/**
 * One post on the calendar: time, platforms, status (icon + words) and the
 * start of the text. Links to the composer. Drafts and scheduled posts can
 * be dragged to another day.
 */
export function PostChip({
  post,
  accounts,
  variant = "grid",
  dragging = false,
  onDragStart,
  onDragEnd,
}: {
  post: Post;
  /** Known accounts, for target names. */
  accounts: readonly AccountLabel[];
  variant?: "grid" | "list";
  dragging?: boolean;
  onDragStart?: (post: Post) => void;
  onDragEnd?: () => void;
}) {
  const iso = postCalendarTime(post);
  const time = iso ? formatLocal(iso, "time") : "No time";
  const excerpt = postExcerpt(post);
  const movable = isMovable(post);
  const targets = postTargets(post, accounts);
  const to = targetsText(post.platforms, targets);
  const formats = formatsText(post);
  const label = `${time}, ${statusLabel(post.status)}${formats ? `, ${formats}` : ""}, to ${to}: ${excerpt.length > 120 ? `${excerpt.slice(0, 117)}...` : excerpt}`;
  const title = `To ${to}${movable && variant === "grid" ? ". Open it, or drag it to another day." : ""}`;

  const handleDragStart = (e: DragEvent<HTMLAnchorElement>) => {
    if (!movable) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData(POST_ID_MIME, post.id);
    e.dataTransfer.effectAllowed = "move";
    onDragStart?.(post);
  };

  // The link's aria-label names every target account, so the icons are decorative here.
  const icons = (
    <span className="flex shrink-0 items-center gap-1" aria-hidden>
      {post.platforms.map((p) => {
        const count = targets.filter((t) => t.platform === p).length;
        return (
          <span key={p} className="inline-flex items-center gap-px">
            <PlatformIcon platform={p} size={variant === "grid" ? 14 : 16} />
            {count > 1 ? (
              <span className={cn("tabular font-semibold text-ink-2", variant === "grid" ? "text-[10px]" : "text-xs")}>×{count}</span>
            ) : null}
          </span>
        );
      })}
    </span>
  );

  return (
    <Link
      href={`/compose?id=${encodeURIComponent(post.id)}`}
      aria-label={label}
      title={title}
      draggable={movable && variant === "grid"}
      onDragStart={variant === "grid" ? handleDragStart : undefined}
      onDragEnd={variant === "grid" ? onDragEnd : undefined}
      className={cn(
        "block w-full rounded-md border border-line bg-surface text-left transition-colors hover:border-line-strong hover:bg-surface-2",
        variant === "grid" ? "px-1.5 py-1" : "px-3 py-2.5",
        movable && variant === "grid" && "cursor-grab active:cursor-grabbing",
        dragging && "opacity-40",
      )}
    >
      <span className="flex items-center justify-between gap-1.5">
        <span className={cn("tabular font-semibold text-ink", variant === "grid" ? "text-[11px]" : "text-sm")}>{time}</span>
        {icons}
      </span>
      <span className={cn("flex flex-wrap items-center gap-1", variant === "grid" ? "mt-1" : "mt-1.5")}>
        <StatusBadge status={post.status} compact={variant === "grid"} />
        {/* The link's aria-label already names the formats. */}
        <FormatBadges post={post} compact={variant === "grid"} />
      </span>
      <span
        className={cn(
          "mt-1 block break-words text-ink-2",
          variant === "grid" ? "line-clamp-2 text-[11px] leading-snug" : "line-clamp-2 text-sm",
        )}
      >
        {excerpt}
      </span>
    </Link>
  );
}
