/**
 * Inbox rules that don't need a server: ids, filtering, sorting, unread
 * counts, reply limits and how saved read state applies to a fetched item.
 * Pure: safe for client components, server code and node:test.
 */
import { PLATFORM_INFO, PLATFORMS } from "../platforms/meta.ts";
import type { AccountId, InboxItem, InboxKind, Platform, PlatformState } from "../types.ts";

/* ---------- Ids ---------- */

/** `${platform}:${externalId}`: the only item ids the inbox actions accept. */
export const INBOX_ID_PATTERN = /^(instagram|facebook|youtube|x):[A-Za-z0-9_.:-]{1,200}$/;

/** What a reply can be addressed to (comment id, conversation/recipient id, tweet id). */
export const REPLY_TARGET_PATTERN = /^[A-Za-z0-9_.:|-]{1,300}$/;

/** `${platform}:${externalId}` of a connected (or demo) account. */
export const ACCOUNT_ID_PATTERN = /^(instagram|facebook|youtube|x):[A-Za-z0-9_.:-]{1,200}$/;

export const INBOX_KINDS: readonly InboxKind[] = ["comment", "message", "mention"] as const;

export function parseInboxId(id: string): { platform: Platform; externalId: string } | null {
  if (typeof id !== "string" || !INBOX_ID_PATTERN.test(id)) return null;
  const at = id.indexOf(":");
  return { platform: id.slice(0, at) as Platform, externalId: id.slice(at + 1) };
}

/** The platform an account or item id belongs to, or null. */
export function platformOfId(id: string): Platform | null {
  return parseInboxId(id)?.platform ?? null;
}

/* ---------- Ownership (which ids a workspace may act on) ---------- */

/**
 * The ids (once each, in order) that can belong to one of `accountIds`.
 * An item id carries its platform, not its account, so this keeps the ids
 * whose platform has one of the accounts and drops the rest: an id of a
 * platform the workspace hasn't connected, or that isn't an inbox id.
 */
export function idsOnAccounts(ids: readonly string[], accountIds: readonly AccountId[]): string[] {
  const platforms = new Set(accountIds.map(platformOfId).filter((p) => p !== null));
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const platform = platformOfId(id);
    if (platform !== null && platforms.has(platform)) kept.push(id);
  }
  return kept;
}

/**
 * A reply to `itemId` may go out from `accountId`: the account is one of
 * `accountIds` (the workspace's live accounts) and on the item's platform.
 */
export function mayReplyFrom(itemId: string, accountId: string, accountIds: readonly AccountId[]): boolean {
  const platform = platformOfId(itemId);
  return platform !== null && platformOfId(accountId) === platform && accountIds.includes(accountId);
}

/* ---------- Where a Demo badge or an error links to ---------- */

/** Sign-in for a visitor trying the demo, back to the inbox afterwards. */
export const SIGN_IN_TO_INBOX = "/login?next=%2Finbox";

export type InboxFixHref = "/accounts" | "/setup" | typeof SIGN_IN_TO_INBOX;

/** Who is looking, as far as links go. */
export type InboxLinkViewer = { kind: "user"; admin: boolean } | { kind: "demo"; reason: "setup" | "visitor" };

/**
 * Where to go to make a platform live:
 * - a visitor trying the demo: sign in (their own inbox is behind it);
 * - the app isn't set up yet: the Setup page;
 * - a signed-in user: Accounts, except that missing app keys are fixed on
 *   Setup, which only admins can open (members go to Accounts, which says
 *   what's available).
 */
export function inboxFixHref(state: PlatformState, viewer: InboxLinkViewer): InboxFixHref {
  if (viewer.kind === "demo") return viewer.reason === "visitor" ? SIGN_IN_TO_INBOX : "/setup";
  return state === "needs-app-keys" && viewer.admin ? "/setup" : "/accounts";
}

/**
 * One link for the header's Demo badge: the shared one when every demo
 * platform agrees, otherwise the one that isn't Accounts (signing in or
 * Setup unblocks more than connecting one account does).
 */
export function summaryFixHref(statuses: readonly Pick<InboxPlatformStatus, "live" | "fixHref">[]): InboxFixHref {
  const hrefs = [...new Set(statuses.filter((s) => !s.live).map((s) => s.fixHref))];
  return hrefs.find((h) => h !== "/accounts") ?? hrefs[0] ?? "/accounts";
}

/* ---------- Per-platform status (shared by the service and the UI) ---------- */

/** An account the inbox shows items for: a connected one when the platform is live, a demo one otherwise. */
export interface InboxAccount {
  id: AccountId;
  platform: Platform;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  /** Items for this account are real. */
  live: boolean;
  /** The live fetch for this account failed; it shows no items this time. */
  error?: string;
}

export interface InboxPlatformStatus {
  platform: Platform;
  /** Items for this platform are real (fetched from its connected accounts). */
  live: boolean;
  state: PlatformState;
  /** Why the platform shows demo items; empty when live. */
  reason: string;
  /** Where to go to fix the demo reason (inboxFixHref). */
  fixHref: InboxFixHref;
  /** The accounts whose items are shown, in display order. */
  accounts: InboxAccount[];
}

/* ---------- Reply limits ---------- */

/**
 * Most characters a reply may have. Replies have their own limits, which
 * differ from post limits: Instagram DMs take 1,000 characters, Messenger
 * 2,000, Facebook comments 8,000, YouTube comments 10,000, X 280.
 */
export function replyLimit(platform: Platform, kind: InboxKind): number {
  if (platform === "instagram") return kind === "message" ? 1_000 : PLATFORM_INFO.instagram.textLimit;
  if (platform === "facebook") return kind === "message" ? 2_000 : 8_000;
  if (platform === "youtube") return 10_000;
  return PLATFORM_INFO.x.textLimit;
}

/* ---------- Time ---------- */

function time(iso: string): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

/** When the other person last wrote: the item itself or their latest reply in the thread. */
export function lastIncomingAt(item: Pick<InboxItem, "createdAt" | "replies">): string {
  let latest = item.createdAt;
  for (const reply of item.replies) {
    if (!reply.fromUs && time(reply.createdAt) > time(latest)) latest = reply.createdAt;
  }
  return latest;
}

/** The thread's last word is ours (we already answered). */
export function lastWordIsOurs(item: Pick<InboxItem, "createdAt" | "replies">): boolean {
  let latest: { at: number; fromUs: boolean } = { at: time(item.createdAt), fromUs: false };
  for (const reply of item.replies) {
    const at = time(reply.createdAt);
    if (at >= latest.at) latest = { at, fromUs: reply.fromUs };
  }
  return latest.fromUs;
}

/**
 * Whether a live item reads as read, given its saved state.
 * - No saved state: read only when we already had the last word (answered
 *   from the platform's own app), otherwise unread.
 * - Saved as read: unread again if they wrote after it was marked read.
 * - Saved as unread: unread.
 */
export function resolveRead(
  item: Pick<InboxItem, "createdAt" | "replies">,
  state: { read: boolean; readAt: Date | string | null } | null | undefined,
): boolean {
  if (!state) return lastWordIsOurs(item);
  if (!state.read) return false;
  if (!state.readAt) return true;
  const readAt = state.readAt instanceof Date ? state.readAt.getTime() : time(state.readAt);
  return time(lastIncomingAt(item)) <= readAt;
}

/* ---------- Filtering and sorting ---------- */

export interface InboxFilter {
  platform: Platform | "all";
  /** One account's items only. Should belong to `platform` when that is set. */
  account: AccountId | "all";
  kind: InboxKind | "all";
  unreadOnly: boolean;
  query: string;
}

export const DEFAULT_FILTER: InboxFilter = { platform: "all", account: "all", kind: "all", unreadOnly: false, query: "" };

export function isFilterActive(filter: InboxFilter): boolean {
  return (
    filter.platform !== "all" ||
    filter.account !== "all" ||
    filter.kind !== "all" ||
    filter.unreadOnly ||
    filter.query.trim() !== ""
  );
}

/**
 * Applies a filter change, keeping platform and account consistent: picking
 * a platform drops an account from another platform; picking an account
 * keeps the platform filter only if it matches.
 */
export function updateFilter(filter: InboxFilter, change: Partial<InboxFilter>): InboxFilter {
  const next = { ...filter, ...change };
  if (next.account !== "all") {
    const accountPlatform = platformOfId(next.account);
    if (change.platform !== undefined && next.platform !== "all" && accountPlatform !== next.platform) next.account = "all";
    else if (change.account !== undefined && next.platform !== "all" && accountPlatform !== next.platform) next.platform = "all";
  }
  return next;
}

/** Lowercase, accents and "@" removed, so "@Zoë" finds "zoe". */
function normalize(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").replace(/@/g, "").toLowerCase();
}

/** Every word of the query appears in the author, handle, text, post title or a reply. */
export function matchesSearch(item: InboxItem, query: string): boolean {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = normalize(
    [item.authorName, item.authorHandle ?? "", item.text, item.contextTitle ?? "", ...item.replies.map((r) => r.text)].join("\n"),
  );
  return terms.every((term) => haystack.includes(term));
}

export interface FilterOptions {
  /**
   * Ids that stay in the list under "Unread only" after being read, so the
   * conversation you just opened doesn't vanish while you read it.
   */
  keepIds?: readonly string[];
}

export function filterInbox<T extends InboxItem>(items: readonly T[], filter: InboxFilter, options: FilterOptions = {}): T[] {
  const keep = new Set(options.keepIds ?? []);
  return items.filter((item) => {
    if (filter.platform !== "all" && item.platform !== filter.platform) return false;
    if (filter.account !== "all" && item.accountId !== filter.account) return false;
    if (filter.kind !== "all" && item.kind !== filter.kind) return false;
    if (filter.unreadOnly && item.read && !keep.has(item.id)) return false;
    return matchesSearch(item, filter.query);
  });
}

/** Newest first by when the item was written; ties broken by id so the order is stable. Returns a new array. */
export function sortNewestFirst<T extends Pick<InboxItem, "id" | "createdAt">>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => time(b.createdAt) - time(a.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export interface UnreadCounts {
  total: number;
  byPlatform: Record<Platform, number>;
  /** Only accounts with something unread appear; read it with `?? 0`. */
  byAccount: Record<AccountId, number>;
}

export function unreadCounts(items: readonly Pick<InboxItem, "platform" | "accountId" | "read">[]): UnreadCounts {
  const byPlatform = Object.fromEntries(PLATFORMS.map((p) => [p, 0])) as Record<Platform, number>;
  const byAccount: Record<AccountId, number> = {};
  let total = 0;
  for (const item of items) {
    if (item.read) continue;
    byPlatform[item.platform] += 1;
    byAccount[item.accountId] = (byAccount[item.accountId] ?? 0) + 1;
    total += 1;
  }
  return { total, byPlatform, byAccount };
}
