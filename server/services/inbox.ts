import "server-only";
import { requireViewer, scopeOf, type DemoViewer, type UserViewer } from "../auth/viewer";
import type { WorkspaceScope } from "../db/scope";
import { getInboxStates, markInboxReplied, setInboxRead, type InboxReadState } from "../repositories/inbox-state";
import { demoAccountById, demoAccountViews } from "../demo/workspace";
import { demoInboxItemsFor } from "../demo/inbox";
import { getWorkspaceMode } from "./workspace-mode";
import { NotImplementedError, PlatformApiError } from "../platforms/adapter";
import { PLATFORM_INFO, PLATFORMS } from "../../lib/platforms/meta";
import { withAccount } from "../platforms/run";
import type { AccountId, ConnectedAccountView, InboxItem, InboxKind, InboxReply, Platform, WorkspaceMode } from "../../lib/types";
import { WorkspaceCache } from "../../lib/inbox/cache";
import { safeHttpsUrl, scrubErrorText } from "../../lib/inbox/safe-text";
import {
  INBOX_KINDS,
  idsOnAccounts,
  inboxFixHref,
  mayReplyFrom,
  parseInboxId,
  platformOfId,
  resolveRead,
  sortNewestFirst,
  type InboxAccount,
  type InboxPlatformStatus,
} from "../../lib/inbox/filter";

/**
 * The inbox's data access layer.
 *
 * - A demo viewer (the app isn't set up, or a visitor trying the demo) gets
 *   the demo inbox; nothing is fetched or saved.
 * - A signed-in user gets their own workspace: every live account is fetched
 *   in parallel, each with its own timeout, so one slow or broken account
 *   never blocks the others; platforms that aren't live show demo items from
 *   their demo accounts. Read/replied state for live items is saved per
 *   workspace (server/repositories/inbox-state.ts).
 *
 * Writes take the workspace scope from the action's authorize() and only act
 * on that workspace's live accounts.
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
 * per post, so its results are kept longer. Refresh skips this, except that
 * an X fetch less than a minute old is kept even then.
 */
const CACHE_TTL_MS = { free: 2 * 60_000, paid: 15 * 60_000 };
const PAID_REFRESH_FLOOR_MS = 60_000;
/** Most accounts cached per server instance, across all workspaces. */
const CACHE_MAX_ENTRIES = 500;

/** What a visitor trying the demo reads next to a Demo badge. */
const VISITOR_REASON = "Sample data. Sign in to see your own inbox.";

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

/* ---------- Short-lived cache of live fetches (per server instance), by workspace and account ---------- */

interface CachedFetch {
  platform: Platform;
  items: InboxItem[];
}

const globalForInbox = globalThis as unknown as { _smhInboxCache?: WorkspaceCache<CachedFetch> };

function liveCache(): WorkspaceCache<CachedFetch> {
  globalForInbox._smhInboxCache ??= new WorkspaceCache<CachedFetch>(CACHE_MAX_ENTRIES);
  return globalForInbox._smhInboxCache;
}

/**
 * Forgets the workspace's cached live fetches (one account, or all of them),
 * so the next read calls the platform again. Other workspaces are untouched.
 */
export function clearInboxCache(scope: WorkspaceScope, accountId?: AccountId): void {
  if (accountId) liveCache().delete(scope.workspaceId, accountId);
  else liveCache().clearWorkspace(scope.workspaceId);
}

/** Refresh: like clearInboxCache(scope), but an X fetch under a minute old is kept (X reads are paid per post). */
export function refreshInbox(scope: WorkspaceScope): void {
  const now = Date.now();
  liveCache().clearWorkspace(
    scope.workspaceId,
    (_, entry) => PLATFORM_INFO[entry.value.platform].paidApi && now - entry.at < PAID_REFRESH_FLOOR_MS,
  );
}

/* ---------- Helpers ---------- */

function withTimeout<T>(promise: Promise<T>, ms: number, name: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new InboxTimeoutError(name)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Platform error text, made safe to show: only our own error types' messages
 * are used (anything else gets `fallback`), with tokens and raw payloads
 * removed, and not too long.
 */
export function safeErrorMessage(err: unknown, fallback: string): string {
  const raw =
    err instanceof PlatformApiError || err instanceof NotImplementedError || err instanceof InboxTimeoutError
      ? err.message
      : fallback;
  return scrubErrorText(raw, fallback);
}

/** Server log line without tokens or raw payloads (any error's message, scrubbed). */
export function logInboxError(what: string, err: unknown): void {
  const detail = err instanceof Error ? `${err.name}: ${scrubErrorText(err.message, "(no message)")}` : "unknown error";
  console.error(`[inbox] ${what}:`, detail);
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
 * nothing else (raw API payloads, tokens) can reach the browser, links that
 * aren't https are dropped, and the item is tied to the account it was
 * fetched for. Text stays plain text: the UI renders it as text, never HTML.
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
    authorAvatarUrl: safeHttpsUrl(raw.authorAvatarUrl),
    text: text(raw.text, 20_000),
    createdAt: iso(raw.createdAt),
    contextTitle: text(raw.contextTitle, 500) || null,
    contextUrl: safeHttpsUrl(raw.contextUrl),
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

async function fetchAccountItems(scope: WorkspaceScope, account: ConnectedAccountView, fresh: boolean): Promise<InboxItem[]> {
  const cached = liveCache().get(scope.workspaceId, account.id);
  const ttl = PLATFORM_INFO[account.platform].paidApi ? CACHE_TTL_MS.paid : CACHE_TTL_MS.free;
  if (!fresh && cached && Date.now() - cached.at < ttl) return cached.value.items;

  const label = `${PLATFORM_INFO[account.platform].name} (${account.name})`;
  const raw = await withTimeout(
    withAccount(scope, account.id, (stored, adapter) => adapter.fetchInbox(stored)),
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
  liveCache().set(scope.workspaceId, account.id, { platform: account.platform, items });
  return items;
}

/** The live accounts of a signed-in user's workspace (none for a demo viewer), by the workspace mode. */
function liveAccountsOf(mode: WorkspaceMode): ConnectedAccountView[] {
  if (!mode.storage) return [];
  return PLATFORMS.filter((p) => mode.platforms[p].liveData).flatMap((p) => mode.platforms[p].accounts);
}

function toInboxAccount(view: ConnectedAccountView, live: boolean, error?: string): InboxAccount {
  return {
    id: view.id,
    platform: view.platform,
    name: view.name,
    handle: view.handle,
    avatarUrl: safeHttpsUrl(view.avatarUrl),
    live,
    ...(error ? { error } : {}),
  };
}

/* ---------- Reads ---------- */

/**
 * Everything the inbox page shows, for whoever is looking: sample data for a
 * demo viewer, the user's own workspace otherwise. Someone who is neither is
 * sent to /login. Never throws for one account's failure: that account
 * carries the error and everything else still renders.
 */
export async function getInbox(options: { fresh?: boolean } = {}): Promise<InboxData> {
  const viewer = await requireViewer();
  const mode = await getWorkspaceMode();
  const now = new Date();
  if (viewer.kind === "demo" || !mode.storage) return demoInbox(viewer, mode, now);
  return userInbox(viewer, mode, now, options.fresh === true);
}

/** Sample data for every platform; nothing is fetched or read from the database. */
function demoInbox(viewer: DemoViewer | UserViewer, mode: WorkspaceMode, now: Date): InboxData {
  const linkViewer = viewer.kind === "demo" ? viewer : { kind: "user" as const, admin: viewer.role === "admin" };
  const visitor = viewer.kind === "demo" && viewer.reason === "visitor";
  const statuses: InboxPlatformStatus[] = PLATFORMS.map((platform) => {
    const pm = mode.platforms[platform];
    return {
      platform,
      live: false,
      state: pm.state,
      reason: visitor ? VISITOR_REASON : pm.reason,
      fixHref: inboxFixHref(pm.state, linkViewer),
      accounts: demoAccountViews(platform, now).map((a) => toInboxAccount(a, false)),
    };
  });
  return { items: demoInboxItemsFor(PLATFORMS, now), statuses, fetchedAt: now.toISOString(), readStateError: false };
}

/** The user's own workspace: live accounts fetched, demo items for platforms that aren't live. */
async function userInbox(viewer: UserViewer, mode: WorkspaceMode, now: Date, fresh: boolean): Promise<InboxData> {
  const scope = scopeOf(viewer);
  const linkViewer = { kind: "user" as const, admin: viewer.role === "admin" };
  const liveAccounts = liveAccountsOf(mode);
  const demoPlatforms = PLATFORMS.filter((p) => !mode.platforms[p].liveData);

  const results = await Promise.allSettled(liveAccounts.map((a) => fetchAccountItems(scope, a, fresh)));

  const errors = new Map<AccountId, string>();
  const liveItems: InboxItem[] = [];
  const seen = new Set<string>();
  results.forEach((result, i) => {
    const account = liveAccounts[i];
    if (result.status === "rejected") {
      logInboxError(`fetch failed for a ${account.platform} account`, result.reason);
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
  let states = new Map<string, InboxReadState>();
  if (liveItems.length > 0) {
    try {
      states = await getInboxStates(scope, liveItems.map((i) => i.id));
    } catch (err) {
      logInboxError("could not read inbox state", err);
      readStateError = true;
    }
  }

  const items = sortNewestFirst([
    ...liveItems.map((item) => ({ ...item, read: resolveRead(item, states.get(item.id)) })),
    ...demoInboxItemsFor(demoPlatforms, now),
  ]);

  const statuses: InboxPlatformStatus[] = PLATFORMS.map((platform) => {
    const pm = mode.platforms[platform];
    // Live: the connected accounts. Otherwise its demo accounts (also for X
    // when it's connected but paid reads are off, since its items are then demo items).
    const accounts = pm.liveData ? pm.accounts : demoAccountViews(platform, now);
    return {
      platform,
      live: pm.liveData,
      state: pm.state,
      reason: pm.reason,
      fixHref: inboxFixHref(pm.state, linkViewer),
      accounts: accounts.map((a) => toInboxAccount(a, pm.liveData, errors.get(a.id))),
    };
  });

  return { items, statuses, fetchedAt: now.toISOString(), readStateError };
}

/* ---------- Writes: the scope comes from the action's authorize("workspace:write") ---------- */

/**
 * Saves read/unread in the workspace for items of its live platforms. Other
 * ids (demo items, whose state lives in the browser, or platforms this
 * workspace hasn't connected) are skipped. Returns how many were saved and
 * skipped.
 */
export async function setReadState(
  scope: WorkspaceScope,
  ids: readonly string[],
  read: boolean,
): Promise<{ saved: number; skipped: number }> {
  const mode = await getWorkspaceMode();
  const unique = [...new Set(ids)];
  const live = idsOnAccounts(
    unique,
    liveAccountsOf(mode).map((a) => a.id),
  );
  if (live.length > 0) await setInboxRead(scope, live, read);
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
 * Sends a reply from one of the workspace's live accounts. For an item of a
 * platform that isn't live in this workspace (a demo item) nothing is sent.
 * The account must be on the item's platform and, when live, one of the
 * workspace's connected accounts (demo: one of its demo accounts). A sent
 * reply also marks the item read and replied.
 * Throws InboxInputError for a bad item/account, and PlatformApiError /
 * NotImplementedError when the platform refuses.
 */
export async function replyToItem(scope: WorkspaceScope, input: ReplyInput): Promise<ReplyOutcome> {
  const parsed = parseInboxId(input.itemId);
  if (!parsed) throw new InboxInputError("That conversation couldn't be found.");
  const { platform } = parsed;
  if (platformOfId(input.accountId) !== platform) {
    throw new InboxInputError(`That account isn't a ${PLATFORM_INFO[platform].name} account.`);
  }

  const mode = await getWorkspaceMode();
  const pm = mode.platforms[platform];

  if (!mode.storage || !pm.liveData) {
    if (demoAccountById(input.accountId)?.platform !== platform) {
      throw new InboxInputError("That account isn't connected. Refresh the inbox and try again.");
    }
    return { demo: true, platform, reason: pm.reason };
  }

  const liveIds = liveAccountsOf(mode).map((a) => a.id);
  const account = pm.accounts.find((a) => a.id === input.accountId);
  if (!account || !mayReplyFrom(input.itemId, account.id, liveIds)) {
    throw new InboxInputError("That account isn't connected any more. Refresh the inbox and try again.");
  }

  // withAccount looks the account up inside this workspace only.
  await withAccount(scope, account.id, (stored, adapter) =>
    adapter.reply(stored, { kind: input.kind, replyTarget: input.replyTarget }, input.text),
  );

  const now = new Date();
  try {
    await markInboxReplied(scope, input.itemId, now);
  } catch (err) {
    // The reply is already out; a failed bookkeeping write mustn't report it as failed.
    logInboxError("could not record reply state", err);
  }
  clearInboxCache(scope, account.id);

  return {
    demo: false,
    platform,
    reply: { authorName: account.name, text: input.text, createdAt: now.toISOString(), fromUs: true },
  };
}
