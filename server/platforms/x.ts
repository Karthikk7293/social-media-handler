import "server-only";
import { getStoredAccount } from "../repositories/accounts";
import { config } from "../env";
import { dateKey } from "../../lib/range";
import type { DailyMetric, DateKey, InboxItem, MediaItem, TopPost } from "../../lib/types";
import {
  PlatformApiError,
  type AuthorizeParams,
  type ConnectResult,
  type ExchangeParams,
  type PlatformAdapter,
  type PublishInput,
  type PublishOutput,
  type StoredAccount,
  type TokenSet,
} from "./adapter";
import {
  MediaTooLargeError,
  X_MAX_IMAGES,
  X_SCOPES,
  X_TEXT_LIMIT,
  aggregateXDaily,
  expiresAtFrom,
  isAllowedMediaUrl,
  mapXMentions,
  needsRefresh,
  parseScopes,
  rankXTopPosts,
  readCapped,
  xAvatarUrl,
  xImageType,
  xPostUrl,
  xWeightedLength,
  type XTweet,
  type XUser,
} from "./google-x-mapping";
import { requestJson, withQuery } from "./http";

/**
 * X (Twitter) API v2 with OAuth 2.0 Authorization Code + PKCE, as a
 * confidential client (token calls use HTTP Basic auth with the client id and
 * secret).
 *
 * The X API is pay-per-use: posting and every post read cost credits. Posting
 * works as soon as the account is connected; every read (analytics, top
 * posts, mentions) is refused unless X_ENABLE_READS=true.
 *
 * Docs:
 * - OAuth 2.0: https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code
 * - Create post: https://docs.x.com/x-api/posts/create-post
 * - Media upload: https://docs.x.com/x-api/media/upload-media
 */

const AUTHORIZE_URL = "https://x.com/i/oauth2/authorize";
const TOKEN_URL = "https://api.x.com/2/oauth2/token";
const API = "https://api.x.com/2";

/** Access tokens last 2 hours; refresh when less than this is left. */
const REFRESH_WINDOW_MS = 5 * 60_000;
/** X's simple upload takes images up to 5 MB. */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** Most of the account's own posts read per analytics sync (100 per page, each post read is billed). */
const MAX_TIMELINE_PAGES = 3;
const MENTIONS_PER_FETCH = 25;

interface XTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
}

interface XListResponse<T> {
  data?: T[];
  includes?: { users?: XUser[] };
  meta?: { next_token?: string; result_count?: number };
}

function credentials(): { clientId: string; clientSecret: string } {
  const { xClientId, xClientSecret } = config();
  if (!xClientId || !xClientSecret) throw new PlatformApiError("x", "X app keys are missing: set X_CLIENT_ID and X_CLIENT_SECRET.");
  return { clientId: xClientId, clientSecret: xClientSecret };
}

function basicAuth(): Record<string, string> {
  const { clientId, clientSecret } = credentials();
  return { Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}` };
}

function bearer(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

function userIdOf(account: StoredAccount): string {
  return account.extra.userId ?? account.externalId;
}

/** Every X read is billed, so reads only happen when the owner opted in. */
function requireReads(): void {
  if (!config().xEnableReads) {
    throw new PlatformApiError(
      "x",
      "X reads are paid (about $0.005 per post read); set X_ENABLE_READS=true to fetch live X analytics, top posts and mentions.",
    );
  }
}

async function getMe(accessToken: string, fields: string): Promise<XUser> {
  const data = await requestJson<{ data?: XUser }>("x", withQuery(`${API}/users/me`, { "user.fields": fields }), {
    headers: bearer(accessToken),
  });
  if (!data.data?.id) throw new PlatformApiError("x", "X didn't return the connected account.");
  return data.data;
}

function tokenSetFrom(token: XTokenResponse): TokenSet {
  return {
    accessToken: token.access_token,
    ...(token.refresh_token ? { refreshToken: token.refresh_token } : {}),
    expiresAt: expiresAtFrom(token.expires_in),
    scopes: parseScopes(token.scope, X_SCOPES),
  };
}

/**
 * Refresh tokens are single-use: two refreshes with the same one would make
 * the second fail. Concurrent refreshes in this process share one request.
 */
const inflightRefresh = new Map<string, Promise<TokenSet>>();

async function refreshWith(refreshToken: string): Promise<TokenSet> {
  const { clientId } = credentials();
  const token = await requestJson<XTokenResponse>("x", TOKEN_URL, {
    method: "POST",
    headers: basicAuth(),
    form: { grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId },
  });
  return tokenSetFrom(token);
}

async function ownTimeline(account: StoredAccount, params: Record<string, string | number | undefined>, maxPages: number): Promise<XTweet[]> {
  const tweets: XTweet[] = [];
  let paginationToken: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const data = await requestJson<XListResponse<XTweet>>(
      "x",
      withQuery(`${API}/users/${encodeURIComponent(userIdOf(account))}/tweets`, {
        ...params,
        "tweet.fields": "created_at,public_metrics",
        exclude: "retweets,replies",
        pagination_token: paginationToken,
      }),
      { headers: bearer(account.accessToken) },
    );
    tweets.push(...(data.data ?? []));
    paginationToken = data.meta?.next_token;
    if (!paginationToken) break;
  }
  return tweets;
}

async function createPost(account: StoredAccount, body: Record<string, unknown>): Promise<string> {
  const data = await requestJson<{ data?: { id?: string } }>("x", `${API}/tweets`, {
    method: "POST",
    headers: bearer(account.accessToken),
    json: body,
  });
  if (!data.data?.id) throw new PlatformApiError("x", "X accepted the post but didn't return its id.");
  return data.data.id;
}

async function uploadImage(account: StoredAccount, item: MediaItem): Promise<string> {
  if (!isAllowedMediaUrl(item.url)) {
    throw new PlatformApiError("x", "Images have to be uploaded through the app (Cloudinary) before they can go to X.");
  }
  if (item.bytes && item.bytes > MAX_IMAGE_BYTES) throw new PlatformApiError("x", "Images on X must be 5 MB or smaller.");

  let res: Response;
  try {
    res = await fetch(item.url, { signal: AbortSignal.timeout(60_000), cache: "no-store" });
  } catch {
    throw new PlatformApiError("x", "An image couldn't be downloaded from Cloudinary.");
  }
  if (!res.ok) throw new PlatformApiError("x", `An image couldn't be downloaded from Cloudinary (${res.status}).`);
  const type = xImageType(res.headers.get("content-type"));
  if (!type) {
    await res.body?.cancel().catch(() => undefined);
    throw new PlatformApiError("x", "X accepts JPG, PNG, GIF and WEBP images only.");
  }
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = await readCapped(res, MAX_IMAGE_BYTES);
  } catch (err) {
    if (err instanceof MediaTooLargeError) throw new PlatformApiError("x", "Images on X must be 5 MB or smaller.");
    throw new PlatformApiError("x", "An image download from Cloudinary was interrupted.");
  }

  const form = new FormData();
  form.append("media", new Blob([bytes], { type }), `image.${type.split("/")[1]}`);
  form.append("media_category", "tweet_image");
  const data = await requestJson<{ data?: { id?: string } }>("x", `${API}/media/upload`, {
    method: "POST",
    headers: bearer(account.accessToken),
    body: form,
    timeoutMs: 60_000,
  });
  if (!data.data?.id) throw new PlatformApiError("x", "X accepted an image but didn't return its media id.");
  return data.data.id;
}

export const xAdapter: PlatformAdapter = {
  platform: "x",
  scopes: [...X_SCOPES],
  usesPkce: true,

  isConfigured() {
    const c = config();
    return Boolean(c.xClientId && c.xClientSecret);
  },

  /**
   * X's OAuth 2.0 authorize page has no "switch account" or force-login
   * option (only OAuth 1.0a had force_login), so `chooseAccount` is ignored:
   * it always authorizes whoever is signed in to x.com in that browser.
   */
  authorizeUrl({ state, redirectUri, codeChallenge }: AuthorizeParams): string {
    if (!codeChallenge) throw new PlatformApiError("x", "Connecting X needs a PKCE challenge.");
    const { clientId } = credentials();
    return withQuery(AUTHORIZE_URL, {
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: X_SCOPES.join(" "),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
    });
  },

  async exchangeCode({ code, redirectUri, codeVerifier }: ExchangeParams): Promise<ConnectResult[]> {
    if (!codeVerifier) throw new PlatformApiError("x", "The PKCE verifier is missing; start connecting X again.");
    const { clientId } = credentials();
    // X authorization codes are only valid for about 30 seconds.
    const token = await requestJson<XTokenResponse>("x", TOKEN_URL, {
      method: "POST",
      headers: basicAuth(),
      form: { code, grant_type: "authorization_code", redirect_uri: redirectUri, code_verifier: codeVerifier, client_id: clientId },
    });
    if (!token.refresh_token) {
      throw new PlatformApiError("x", "X didn't return a refresh token. Check that the app requests offline.access, then connect again.");
    }

    // One user read at connect time, to know whose account this is.
    const me = await getMe(token.access_token, "name,username,profile_image_url");
    return [
      {
        tokens: tokenSetFrom(token),
        profile: {
          externalId: me.id,
          name: me.name || me.username,
          handle: me.username,
          avatarUrl: xAvatarUrl(me.profile_image_url),
          extra: { userId: me.id, username: me.username },
        },
      },
    ];
  },

  async refreshTokens(account: StoredAccount): Promise<TokenSet | null> {
    if (!needsRefresh(account.tokenExpiresAt, new Date(), REFRESH_WINDOW_MS)) return null;
    const refreshToken = account.refreshToken;
    if (!refreshToken) throw new PlatformApiError("x", "The X connection has no refresh token. Reconnect X.", null, true);

    let pending = inflightRefresh.get(refreshToken);
    if (!pending) {
      pending = refreshWith(refreshToken).finally(() => inflightRefresh.delete(refreshToken));
      inflightRefresh.set(refreshToken, pending);
    }
    try {
      return await pending;
    } catch (err) {
      if (!(err instanceof PlatformApiError) || !(err.authError || err.status === 400)) throw err;
      // Another server instance may have used this refresh token a moment ago and saved the new one.
      const latest = await getStoredAccount(account.scope, account.id).catch(() => null);
      if (
        latest?.refreshToken &&
        latest.refreshToken !== refreshToken &&
        !needsRefresh(latest.tokenExpiresAt, new Date(), 60_000)
      ) {
        return { accessToken: latest.accessToken, refreshToken: latest.refreshToken, expiresAt: latest.tokenExpiresAt };
      }
      throw new PlatformApiError("x", `X access expired or was revoked (${err.message}).`, err.status, true);
    }
  },

  async fetchDailyMetrics(account: StoredAccount, since: DateKey, until: DateKey): Promise<DailyMetric[]> {
    requireReads();
    const now = new Date();
    const today = dateKey(now);
    const last = until < today ? until : today;
    if (since > last) return [];

    // X wants end_time at least a few seconds in the past.
    const endOfRange = new Date(`${last}T23:59:59Z`);
    const latestAllowed = new Date(now.getTime() - 30_000);
    const tweets = await ownTimeline(
      account,
      {
        max_results: 100,
        start_time: `${since}T00:00:00Z`,
        end_time: (endOfRange < latestAllowed ? endOfRange : latestAllowed).toISOString().replace(/\.\d{3}Z$/, "Z"),
      },
      MAX_TIMELINE_PAGES,
    );

    // Followers are only known for now: one user read.
    let followers: number | null = null;
    try {
      const me = await getMe(account.accessToken, "public_metrics");
      followers = me.public_metrics?.followers_count ?? null;
    } catch (err) {
      if (err instanceof PlatformApiError && err.authError) throw err;
    }

    return aggregateXDaily({ accountId: account.id, tweets, since, until: last, today, currentFollowers: followers });
  },

  async fetchTopPosts(account: StoredAccount, limit: number): Promise<TopPost[]> {
    requireReads();
    const max = Math.min(Math.max(Math.floor(limit) || 1, 1), 100);
    // Read a few more posts than asked for so the ranking has something to choose from, but keep it cheap.
    const tweets = await ownTimeline(account, { max_results: Math.min(100, Math.max(10, max * 3)) }, 1);
    return rankXTopPosts(account.id, tweets, account.handle ?? account.extra.username ?? null, max);
  },

  async fetchInbox(account: StoredAccount): Promise<InboxItem[]> {
    requireReads();
    const userId = userIdOf(account);
    const data = await requestJson<XListResponse<XTweet>>(
      "x",
      withQuery(`${API}/users/${encodeURIComponent(userId)}/mentions`, {
        max_results: MENTIONS_PER_FETCH,
        expansions: "author_id",
        "tweet.fields": "created_at,author_id,conversation_id",
        "user.fields": "name,username,profile_image_url",
      }),
      { headers: bearer(account.accessToken) },
    );
    return mapXMentions(account.id, data.data ?? [], data.includes?.users ?? [], userId);
  },

  async reply(account: StoredAccount, item, text: string): Promise<void> {
    // Mentions only reach the inbox through paid reads; without them there is nothing real to reply to.
    requireReads();
    if (item.kind !== "mention") throw new PlatformApiError("x", "On X you can only reply to mentions.");
    if (!/^\d{1,25}$/.test(item.replyTarget)) throw new PlatformApiError("x", "That post can't be replied to.");
    const body = text.trim();
    if (!body) throw new PlatformApiError("x", "Write a reply first.");
    if (xWeightedLength(body) > X_TEXT_LIMIT) throw new PlatformApiError("x", `Replies on X can be at most ${X_TEXT_LIMIT} characters.`);
    await createPost(account, { text: body, reply: { in_reply_to_tweet_id: item.replyTarget } });
  },

  async publish(account: StoredAccount, input: PublishInput): Promise<PublishOutput> {
    const text = input.text.trim();
    if (input.media.some((m) => m.type === "video")) {
      throw new PlatformApiError("x", "Video posts to X aren't supported yet. Attach up to 4 images instead.");
    }
    const images = input.media.filter((m) => m.type === "image");
    if (images.length > X_MAX_IMAGES) throw new PlatformApiError("x", `X allows at most ${X_MAX_IMAGES} images per post.`);
    if (!text && images.length === 0) throw new PlatformApiError("x", "Write something or add an image to post on X.");
    const length = xWeightedLength(text);
    if (length > X_TEXT_LIMIT) {
      throw new PlatformApiError("x", `The post is ${length} characters long; X allows ${X_TEXT_LIMIT} (each link counts as 23).`);
    }

    const mediaIds: string[] = [];
    for (const image of images) mediaIds.push(await uploadImage(account, image));

    const body: Record<string, unknown> = {};
    if (text) body.text = text;
    if (mediaIds.length > 0) body.media = { media_ids: mediaIds };
    const id = await createPost(account, body);
    return { externalId: id, url: xPostUrl(account.handle ?? account.extra.username, id) };
  },
};
