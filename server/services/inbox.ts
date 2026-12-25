import "server-only";
import { authorize, requireUser } from "../auth/session";
import { inboxStateCollection, type InboxStateDoc } from "../repositories/inbox-state";
import { demoAccountById, demoAccountViews } from "../demo/workspace";
import { getWorkspaceMode } from "./workspace-mode";
import { NotImplementedError, PlatformApiError } from "../platforms/adapter";
import { PLATFORM_INFO, PLATFORMS } from "../../lib/platforms/meta";
import { withAccount } from "../platforms/run";
import type { AccountId, ConnectedAccountView, InboxItem, InboxKind, InboxReply, Platform, PlatformMode } from "../../lib/types";
import { demoInboxItemsFor } from "../demo/inbox";
import {
  INBOX_KINDS,
  parseInboxId,
  platformOfId,
  resolveRead,
  sortNewestFirst,
  type InboxAccount,
  type InboxPlatformStatus,
} from "../../lib/inbox/filter";

/**
 * The inbox's data access layer. Every connected account of every live
 * platform is fetched in parallel, each with its own timeout, so one slow or
 * broken account never blocks the others; platforms that aren't live show
 * demo items from their demo accounts. Read/replied state for live items
 * lives in MongoDB (inbox_state), keyed by item id.
 */

export type { InboxAccount, InboxPlatformStatus };

export interface InboxData {
  /** Newest first. */
  items: InboxItem[];
  statuses: InboxPlatformStatus[];
  /** When this was put together (ISO); the UI's "now" for relative times. */
  fetchedAt: string;
  /** Saved read state couldn't be loaded, so live items may show as unread. */
  readStateError: boolean;
}

/** One account's fetch gets this long before it's reported as an error. */
const FETCH_TIMEOUT_MS = 12_000;
/** Most items kept per account per fetch. */
const MAX_ITEMS_PER_ACCOUNT = 150;
/**
 * Live fetches are reused for a short while, so marking items read (which
 * re-renders the page) doesn't call every platform again. X reads cost money
 * per post, so its results are kept longer. The Refresh button skips this.
 */
const CACHE_TTL_MS = { free: 2 * 60_000, paid: 15 * 60_000 };

class InboxTimeoutError extends Error {
  constructor(name: string) {
    super(`${name} took too long to respond. Try Refresh in a minute.`);
    this.name = "InboxTimeoutError";
  }
}

export class InboxInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InboxInputError";
  }
}

/* ---------- Short-lived cache of live fetches (per server instance), by account ---------- */

interface CacheEntry {
  at: number;
  items: InboxItem[];
}

const globalForInbox = globalThis as unknown as { _smhInboxCache?: Map<AccountId, CacheEntry> };

function liveCache(): Map<AccountId, CacheEntry> {
  globalForInbox._smhInboxCache ??= new Map();
  return globalForInbox._smhInboxCache;
}

/** Forget cached live fetches (one account, or all), so the next read calls the platform again. */
export function clearInboxCache(accountId?: AccountId): void {
  if (accountId) liveCache().delete(accountId);
  else liveCache().clear();
}

/* ---------- Helpers ---------- */

function withTimeout<T>(promise: Promise<T>, ms: number, name: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new InboxTimeoutError(name)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Platform error text, made safe to show: no tokens or keys, and not too long. */
export function safeErrorMessage(err: unknown, fallback: string): string {
  const raw =
    err instanceof PlatformApiError || err instanceof NotImplementedError || err instanceof InboxTimeoutError
      ? err.message
      : fallback;
  const cleaned = raw
    .replace(/\b(access_token|refresh_token|client_secret|token|key|secret|code)=([^&\s]+)/gi, "$1=[hidden]")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [hidden]")
    .trim();
  return cleaned.length > 240 ? `${cleaned.slice(0, 237)}…` : cleaned || fallback;
}

function safeUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2_000) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function iso(value: unknown): string {
  const t = typeof value === "string" ? Date.parse(value) : NaN;
  return new Date(Number.isFinite(t) ? t : Date.now()).toISOString();
}

/**
 * Copies only the InboxItem fields out of what an adapter returned, so
 * nothing else (raw API payloads, tokens) can reach the browser, unsafe
 * links are dropped, and the item is tied to the account it was fetched for.
 */
function toItem(account: ConnectedAccountView, raw: InboxItem): InboxItem | null {
  if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || raw.id === "") return null;
  const prefix = `${account.platform}:`;
  return {
    id: raw.id.startsWith(prefix) ? raw.id : `${prefix}${raw.id}`,
    platform: account.platform,
    accountId: account.id,
    kind: INBOX_KINDS.includes(raw.kind) ? raw.kind : "comment",
    authorName: text(raw.authorName, 200) || "Unknown",
    authorHandle: text(raw.authorHandle, 200) || null,
    authorAvatarUrl: safeUrl(raw.authorAvatarUrl),
    text: text(raw.text, 20_000),
    createdAt: iso(raw.createdAt),
    contextTitle: text(raw.contextTitle, 500) || null,
    contextUrl: safeUrl(raw.contextUrl),
    replyTarget: text(raw.replyTarget, 300),
    read: false,
    replies: Array.isArray(raw.replies)
      ? raw.replies.slice(-100).map(
          (reply): InboxReply => ({
            authorName: text(reply?.authorName, 200) || "Unknown",
            text: text(reply?.text, 20_000),
            createdAt: iso(reply?.createdAt),
            fromUs: reply?.fromUs === true,
          }),
        )
      : [],
  };
}

async function fetchAccountItems(account: ConnectedAccountView, fresh: boolean): Promise<InboxItem[]> {
  const cached = liveCache().get(account.id);
  const ttl = PLATFORM_INFO[account.platform].paidApi ? CACHE_TTL_MS.paid : CACHE_TTL_MS.free;
  if (!fresh && cached && Date.now() - cached.at < ttl) return cached.items;

  const label = `${PLATFORM_INFO[account.platform].name} (${account.name})`;
  const raw = await withTimeout(
    withAccount(account.id, (stored, adapter) => adapter.fetchInbox(stored)),
    FETCH_TIMEOUT_MS,
    label,
  );
  const items: InboxItem[] = [];
  const seen = new Set<string>();
  for (const entry of Array.isArray(raw) ? raw : []) {
    const item = toItem(account, entry);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
    if (items.length >= MAX_ITEMS_PER_ACCOUNT) break;
  }
  liveCache().set(account.id, { at: Date.now(), items });
  return items;
}

function fixHref(mode: PlatformMode): "/accounts" | "/settings" {
  return mode.state === "not-connected" || mode.state === "connected" ? "/accounts" : "/settings";
}

/**
 * The accounts whose items the inbox shows for a platform: the connected ones
 * when it's live, otherwise its demo accounts (also for X when it's connected
 * but paid reads are off, since its items are then demo items).
 */
function inboxAccounts(pm: PlatformMode, now: Date): ConnectedAccountView[] {
  return pm.liveData ? pm.accounts : demoAccountViews(pm.platform, now);
}

function toInboxAccount(view: ConnectedAccountView, live: boolean, error?: string): InboxAccount {
  return {
    id: view.id,
    platform: view.platform,
    name: view.name,
    handle: view.handle,
    avatarUrl: safeUrl(view.avatarUrl),
    live,
    ...(error ? { error } : {}),
  };
}

/* ---------- Reads ---------- */

/**
 * Everything the inbox page shows. Signed-out visitors are sent to /login
 * when sign-in is on. Never throws for one account's failure: that
 * account carries the error and everything else still renders.
 */
export async function getInbox(options: { fresh?: boolean } = {}): Promise<InboxData> {
  await requireUser();
  const mode = await getWorkspaceMode();
  const now = new Date();

  const liveAccounts = PLATFORMS.filter((p) => mode.platforms[p].liveData).flatMap((p) => mode.platforms[p].accounts);
  const demoPlatforms = PLATFORMS.filter((p) => !mode.platforms[p].liveData);

  const results = await Promise.allSettled(liveAccounts.map((a) => fetchAccountItems(a, options.fresh === true)));

  const errors = new Map<AccountId, string>();
  const liveItems: InboxItem[] = [];
  const seen = new Set<string>();
  results.forEach((result, i) => {
    const account = liveAccounts[i];
    if (result.status === "rejected") {
      console.error(`[inbox] fetch failed for ${account.id}`, result.reason);
      errors.set(account.id, safeErrorMessage(result.reason, `${account.name} couldn't be loaded.`));
      return;
    }
    // The same post can reach two accounts (a tweet mentioning both): keep it once.
    for (const item of result.value) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      liveItems.push(item);
    }
  });

  let readStateError = false;
  let states = new Map<string, InboxStateDoc>();
  if (liveItems.length > 0) {
    try {
      const docs = await (await inboxStateCollection()).find({ _id: { $in: liveItems.map((i) => i.id) } }).toArray();
      states = new Map(docs.map((doc) => [doc._id, doc]));
    } catch (err) {
      console.error("[inbox] could not read inbox_state", err);
      readStateError = true;
    }
  }

  const items = sortNewestFirst([
    ...liveItems.map((item) => ({ ...item, read: resolveRead(item, states.get(item.id)) })),
    ...demoInboxItemsFor(demoPlatforms, now),
  ]);

  const statuses: InboxPlatformStatus[] = PLATFORMS.map((platform) => {
    const pm = mode.platforms[platform];
    return {
      platform,
      live: pm.liveData,
      state: pm.state,
      reason: pm.reason,
      fixHref: fixHref(pm),
      accounts: inboxAccounts(pm, now).map((a) => toInboxAccount(a, pm.liveData, errors.get(a.id))),
    };
  });

  return { items, statuses, fetchedAt: now.toISOString(), readStateError };
}

/* ---------- Writes (callers validate input shape; these re-check auth and ownership) ---------- */

/**
 * Saves read/unread for live items. Demo items are skipped (their state only
 * lives in the browser). Returns how many were saved and skipped.
 */
export async function setReadState(ids: readonly string[], read: boolean): Promise<{ saved: number; skipped: number }> {
  await authorize();
  const mode = await getWorkspaceMode();
  const unique = [...new Set(ids)];
  const live = unique.filter((id) => {
    const platform = platformOfId(id);
    return platform !== null && mode.storage && mode.platforms[platform].liveData;
  });
  if (live.length > 0) {
    const now = new Date();
    await (await inboxStateCollection()).bulkWrite(
      live.map((id) => ({
        updateOne: {
          filter: { _id: id },
          update: { $set: { read, readAt: read ? now : null }, $setOnInsert: { repliedAt: null } },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  }
  return { saved: live.length, skipped: unique.length - live.length };
}

export interface ReplyInput {
  itemId: string;
  /** The account the item belongs to; the reply goes out from it. */
  accountId: AccountId;
  kind: InboxKind;
  replyTarget: string;
  text: string;
}

export type ReplyOutcome =
  | { demo: true; platform: Platform; reason: string }
  | { demo: false; platform: Platform; reply: InboxReply };

/**
 * Sends a reply from the item's account when its platform is live; for demo
 * items nothing is sent. The account must belong to the item's platform and
 * be one of its connected accounts (live) or demo accounts (demo).
 * A sent reply also marks the item read and replied.
 * Throws InboxInputError for a bad item/account, and PlatformApiError /
 * NotImplementedError when the platform refuses.
 */
export async function replyToItem(input: ReplyInput): Promise<ReplyOutcome> {
  await authorize();
  const parsed = parseInboxId(input.itemId);
  if (!parsed) throw new InboxInputError("That conversation couldn't be found.");
  const { platform } = parsed;
  if (platformOfId(input.accountId) !== platform) {
    throw new InboxInputError(`That account isn't a ${PLATFORM_INFO[platform].name} account.`);
  }

  const mode = await getWorkspaceMode();
  const pm = mode.platforms[platform];
  const live = mode.storage && pm.liveData;

  if (!live) {
    if (demoAccountById(input.accountId)?.platform !== platform) {
      throw new InboxInputError("That account isn't connected. Refresh the inbox and try again.");
    }
    return { demo: true, platform, reason: pm.reason };
  }

  const account = pm.accounts.find((a) => a.id === input.accountId);
  if (!account) throw new InboxInputError("That account isn't connected any more. Refresh the inbox and try again.");

  await withAccount(account.id, (stored, adapter) =>
    adapter.reply(stored, { kind: input.kind, replyTarget: input.replyTarget }, input.text),
  );

  const now = new Date();
  try {
    await (await inboxStateCollection()).updateOne(
      { _id: input.itemId },
      { $set: { read: true, readAt: now, repliedAt: now } },
      { upsert: true },
    );
  } catch (err) {
    // The reply is already out; a failed bookkeeping write mustn't report it as failed.
    console.error("[inbox] could not record reply state", err);
  }
  clearInboxCache(account.id);

  return {
    demo: false,
    platform,
    reply: { authorName: account.name, text: input.text, createdAt: now.toISOString(), fromUs: true },
  };
}
