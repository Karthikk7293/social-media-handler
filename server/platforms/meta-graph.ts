import "server-only";
import { createHmac } from "node:crypto";
import { config } from "../env";
import type { Platform } from "../../lib/types";
import { PlatformApiError } from "./adapter";
import { requestJson, withQuery } from "./http";
import { indexInsights, type RawConversation, type RawInsight, type RawMessage } from "./meta-mapping";

/**
 * Shared plumbing for the Instagram (graph.instagram.com) and Facebook
 * (graph.facebook.com) adapters: versioned base URLs, auth params, capped
 * paging, bounded concurrency, and insights requests that survive Meta
 * removing a metric.
 *
 * Tokens only ever travel in query strings / form bodies sent to Meta.
 * requestJson never puts the URL in an error, so they can't leak into logs.
 */

export type Query = Record<string, string | number | boolean | undefined | null>;

const VERSION_PATTERN = /^v\d+\.\d+$/;

export function graphVersion(): string {
  const version = config().metaGraphVersion;
  return VERSION_PATTERN.test(version) ? version : "v26.0";
}

const strip = (path: string) => path.replace(/^\/+/, "");

/** Instagram API with Instagram Login. */
export const igGraph = (path: string) => `https://graph.instagram.com/${graphVersion()}/${strip(path)}`;
/** Facebook Graph API (Pages). */
export const fbGraph = (path: string) => `https://graph.facebook.com/${graphVersion()}/${strip(path)}`;
/** Facebook video uploads. */
export const fbVideoGraph = (path: string) => `https://graph-video.facebook.com/${graphVersion()}/${strip(path)}`;

/** Instagram Login calls authenticate with the user token alone. */
export function igAuth(token: string): Query {
  return { access_token: token };
}

/**
 * Facebook calls also send appsecret_proof (HMAC of the token with the app
 * secret), so they keep working if "Require app secret" is switched on.
 */
export function fbAuth(token: string): Query {
  const secret = config().facebookAppSecret;
  return {
    access_token: token,
    appsecret_proof: secret ? createHmac("sha256", secret).update(token).digest("hex") : undefined,
  };
}

function formOf(params: Query): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) out[key] = String(value);
  }
  return out;
}

export function graphGet<T>(platform: Platform, url: string, params: Query, timeoutMs?: number): Promise<T> {
  return requestJson<T>(platform, withQuery(url, params), { timeoutMs });
}

export function graphPost<T>(platform: Platform, url: string, params: Query, timeoutMs?: number): Promise<T> {
  return requestJson<T>(platform, url, { method: "POST", form: formOf(params), timeoutMs });
}

/** POST with a JSON body; auth goes in the query string. */
export function graphPostJson<T>(platform: Platform, url: string, auth: Query, json: unknown): Promise<T> {
  return requestJson<T>(platform, withQuery(url, auth), { method: "POST", json });
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Meta throttling: codes 4, 17, 32, 613 and the 8000x business-use-case limits. */
export function isRateLimited(err: PlatformApiError): boolean {
  return err.status === 429 || /\(#(4|17|32|613)\)|\b8000[0-9]\b|limit reached|too many calls|rate limit/i.test(err.message);
}

/**
 * The request itself was refused (unknown metric, field or edge, missing
 * feature): safe to skip that piece. Token, throttling, network and server
 * errors are not, and must propagate.
 */
export function isRequestRejected(err: unknown): err is PlatformApiError {
  return (
    err instanceof PlatformApiError &&
    !err.authError &&
    err.status !== null &&
    err.status >= 400 &&
    err.status < 500 &&
    !isRateLimited(err)
  );
}

/** Run an optional call: a rejected request gives `fallback`, anything else throws. */
export async function optional<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    if (isRequestRejected(err)) return fallback;
    throw err;
  }
}

/** Run a nice-to-have call (a permalink, a view count): any failure but a dead token gives `fallback`. */
export async function bestEffort<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof PlatformApiError && err.authError) throw err;
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// Paging and concurrency
// ---------------------------------------------------------------------------

interface GraphPage<T> {
  data?: T[];
  paging?: { next?: string };
}

const PAGE_CAP = 20;

function isMetaUrl(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && (hostname.endsWith(".facebook.com") || hostname.endsWith(".instagram.com"));
  } catch {
    return false;
  }
}

/**
 * Follows `paging.next` up to `maxPages` (hard cap 20). `stop` ends the walk
 * at the first item it returns true for (that item is not included).
 */
export async function fetchPaged<T>(
  platform: Platform,
  url: string,
  options: { maxPages?: number; maxItems?: number; stop?: (item: T) => boolean } = {},
): Promise<T[]> {
  const maxPages = Math.max(1, Math.min(options.maxPages ?? 5, PAGE_CAP));
  const out: T[] = [];
  let next: string | undefined = url;
  for (let page = 0; next && page < maxPages; page++) {
    const res: GraphPage<T> = await requestJson<GraphPage<T>>(platform, next);
    for (const item of res.data ?? []) {
      if (options.stop?.(item)) return out;
      out.push(item);
      if (options.maxItems && out.length >= options.maxItems) return out;
    }
    next = res.paging?.next && isMetaUrl(res.paging.next) ? res.paging.next : undefined;
  }
  return out;
}

/** Promise.all with at most `limit` calls in flight. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker));
  return results;
}

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// Insights
// ---------------------------------------------------------------------------

export interface InsightsResult {
  byName: Map<string, RawInsight>;
  /** Metrics Meta refused (removed, renamed, or not available for this account). */
  unsupported: Set<string>;
}

/**
 * GET an insights edge for several metrics. Tries them together first; if
 * Meta refuses the batch (typically one removed metric), asks for each
 * metric on its own and skips the ones it refuses. Throws only when every
 * metric is refused, with Meta's own error, so a missing permission still
 * shows up.
 */
export async function fetchInsights(platform: Platform, url: string, metrics: readonly string[], params: Query): Promise<InsightsResult> {
  if (metrics.length === 0) return { byName: new Map(), unsupported: new Set() };
  try {
    const res = await graphGet<{ data?: RawInsight[] }>(platform, url, { ...params, metric: metrics.join(",") });
    return { byName: indexInsights(res.data), unsupported: new Set() };
  } catch (err) {
    if (!isRequestRejected(err) || metrics.length === 1) throw err;
  }

  const byName = new Map<string, RawInsight>();
  const unsupported = new Set<string>();
  let firstError: unknown = null;
  await mapLimit(metrics, 3, async (metric) => {
    try {
      const res = await graphGet<{ data?: RawInsight[] }>(platform, url, { ...params, metric });
      for (const [name, entry] of indexInsights(res.data)) byName.set(name, entry);
    } catch (err) {
      if (!isRequestRejected(err)) throw err;
      unsupported.add(metric);
      firstError ??= err;
    }
  });
  if (unsupported.size === metrics.length && firstError) throw firstError;
  return { byName, unsupported };
}

// ---------------------------------------------------------------------------
// Conversations (Instagram DMs and Messenger)
// ---------------------------------------------------------------------------

const MESSAGE_FIELDS = "id,created_time,message,from,to";

/**
 * Recent conversations with their latest messages. Uses one request with
 * field expansion; if Meta refuses that shape, falls back to the documented
 * step-by-step calls (conversation -> message ids -> message details; Meta
 * only returns details for the 20 newest messages anyway).
 */
export async function fetchConversations(
  platform: Platform,
  options: {
    listUrl: string;
    auth: Query;
    node: (id: string) => string;
    platformParam: "instagram" | "messenger";
    maxConversations?: number;
  },
): Promise<RawConversation[]> {
  const max = options.maxConversations ?? 15;
  try {
    const res = await graphGet<GraphPage<RawConversation>>(platform, options.listUrl, {
      ...options.auth,
      platform: options.platformParam,
      fields: `id,updated_time,participants,messages.limit(10){${MESSAGE_FIELDS}}`,
      limit: max,
    });
    return res.data ?? [];
  } catch (err) {
    if (!isRequestRejected(err)) throw err;
  }

  const list = await graphGet<GraphPage<RawConversation>>(platform, options.listUrl, {
    ...options.auth,
    platform: options.platformParam,
    fields: "id,updated_time",
    limit: Math.min(max, 8),
  });
  return mapLimit(list.data ?? [], 3, async (conversation) => {
    const withIds = await optional(
      graphGet<{ messages?: { data?: { id: string }[] } }>(platform, options.node(conversation.id), {
        ...options.auth,
        fields: "messages",
      }),
      {},
    );
    const ids = (withIds.messages?.data ?? []).slice(0, 4).map((m) => m.id);
    const messages = await mapLimit(ids, 2, (id) =>
      optional(graphGet<RawMessage | null>(platform, options.node(id), { ...options.auth, fields: MESSAGE_FIELDS }), null),
    );
    return { ...conversation, messages: { data: messages.filter((m): m is RawMessage => Boolean(m?.id)) } };
  });
}
