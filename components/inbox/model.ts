/**
 * View-side helpers for the inbox UI: labels, initials and the demo summary.
 * Pure.
 */
import { AtSign, Mail, MessageSquare, type LucideIcon } from "lucide-react";
import { summaryFixHref, type InboxFixHref, type InboxPlatformStatus } from "@/lib/inbox/filter";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import type { InboxKind, InboxReply, InboxItem, Platform } from "@/lib/types";

/** A reply as the thread shows it: from the server, or written here and not confirmed yet. */
export interface ThreadReply extends InboxReply {
  key: string;
  /** sending: on its way; demo: kept here only, nothing was sent. */
  status?: "sending" | "demo";
}

/** An inbox item with this browser's unsaved changes applied. */
export interface ViewItem extends Omit<InboxItem, "replies"> {
  replies: ThreadReply[];
  /** The item is sample data (its platform isn't live). */
  demo: boolean;
  /** Name of the account it belongs to (replies go out as this account). */
  accountName: string;
}

export type SendState = { state: "sending" } | { state: "sent"; demo: boolean; message: string } | { state: "error"; message: string };

export const KIND_FILTERS: { value: InboxKind | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "comment", label: "Comments" },
  { value: "message", label: "Messages" },
  { value: "mention", label: "Mentions" },
];

export const KIND_ICON: Record<InboxKind, LucideIcon> = {
  comment: MessageSquare,
  message: Mail,
  mention: AtSign,
};

/** What the platform calls this kind of item. */
export function kindLabel(platform: Platform, kind: InboxKind): string {
  if (kind === "message") {
    if (platform === "instagram") return "Direct message";
    if (platform === "facebook") return "Messenger";
    return "Message";
  }
  return kind === "mention" ? "Mention" : "Comment";
}

/** "MB" for "Maya Brooks", "M" for "maya.grows"; "?" when there are no letters. */
export function initials(name: string): string {
  const words = name.match(/\p{L}[\p{L}\p{M}'’]*/gu) ?? [];
  const letters = words.slice(0, 2).map((w) => w[0]!.toUpperCase());
  return letters.join("") || "?";
}

export function displayHandle(platform: Platform, handle: string | null): string | null {
  if (!handle) return null;
  return handle.startsWith("@") || platform === "facebook" ? handle : `@${handle}`;
}

const listFormat = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

function stripDemoPrefix(reason: string): string {
  return reason.replace(/^(Demo (data|numbers)|Sample data)\.\s*/i, "").trim();
}

/** One sentence for the header's Demo badge: which platforms are demo and what makes them live. */
export function demoSummary(statuses: readonly InboxPlatformStatus[]): { reason: string; href: InboxFixHref } | null {
  const demo = statuses.filter((s) => !s.live);
  if (demo.length === 0) return null;
  const who =
    demo.length === statuses.length
      ? "Every platform shows demo items."
      : `${listFormat.format(demo.map((s) => PLATFORM_INFO[s.platform].name))} ${demo.length === 1 ? "shows" : "show"} demo items.`;
  const reasons = [...new Set(demo.map((s) => stripDemoPrefix(s.reason)).filter(Boolean))];
  return {
    reason: [who, ...reasons].join(" "),
    href: summaryFixHref(demo),
  };
}

/** The reason in a single platform's Demo badge. */
export function platformDemoReason(status: InboxPlatformStatus): string {
  return stripDemoPrefix(status.reason) || `${PLATFORM_INFO[status.platform].name} shows demo items.`;
}
