import "server-only";
import { config, flags } from "../env";
import { addDays, dateKey, daysBetween } from "../../lib/range";
import type { DateKey, InboxItem } from "../../lib/types";
import { PlatformApiError, type ConnectResult, type PlatformAdapter, type StoredAccount, type TokenSet } from "./adapter";
import { requestJson, withQuery } from "./http";
import {
  bestEffort,
  fetchConversations,
  fetchInsights,
  fetchPaged,
  graphGet,
  graphPost,
  graphPostJson,
  igAuth,
  igGraph,
  isRequestRejected,
  mapLimit,
  optional,
  sleep,
  type InsightsResult,
  type Query,
} from "./meta-graph";
import {
  IG_DAILY_METRICS,
  IG_STORY_BUSINESS_ONLY,
  cleanInstagramCode,
  conversationToInboxItem,
  countByDay,
  dayOf,
  fillTrailingDays,
  followersOn,
  igCommentToInboxItem,
  igDailyMetric,
  igMediaToTopPost,
  instagramContainerParams,
  isInstagramBusiness,
  isNotBusinessError,
  messagingErrorMessage,
  parseInstagramCodeResponse,
  planInstagramPublish,
  rankTopPosts,
  seriesByDay,
  sortInbox,
  totalValue,
  unixDayStart,
  walkBackFollowers,
  type IgPublishPlan,
  type RawIgComment,
  type RawIgMedia,
  type SelfIdentity,
} from "./meta-mapping";

/**
 * Instagram through the "Instagram API with Instagram Login"
 * (graph.instagram.com): a professional (Business or Creator) account, no
 * Facebook Page needed. Stories are the exception: Instagram only lets
 * business accounts publish them through the API. Docs:
 * https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login
 * https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
 */

const SCOPES = [
  "instagram_business_basic",
  "instagram_business_content_publish",
  "instagram_business_manage_comments",
  "instagram_business_manage_messages",
  "instagram_business_manage_insights",
];

const AUTHORIZE_URL = "https://www.instagram.com/oauth/authorize";
const CODE_EXCHANGE_URL = "https://api.instagram.com/oauth/access_token";
const LONG_LIVED_URL = "https://graph.instagram.com/access_token";
const REFRESH_URL = "https://graph.instagram.com/refresh_access_token";

const DAY_MS = 86_400_000;
/** Long-lived tokens last 60 days; refresh once fewer than 10 remain. */
const REFRESH_WINDOW_MS = 10 * DAY_MS;
const DEFAULT_TOKEN_SECONDS = 60 * 86_400;
/** Account insights are kept for 90 days. */
const INSIGHTS_RETENTION_DAYS = 90;
/** `follower_count` covers the last 30 days, excluding today. */
const FOLLOWER_COUNT_DAYS = 30;
const IMAGE_WAIT_MS = 30_000;
const VIDEO_WAIT_MS = 90_000;
const COMMENT_MAX_CHARS = 2200;
const MESSAGE_MAX_BYTES = 1000;

const MEDIA_FIELDS = "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count";
const COMMENT_FIELDS = "id,text,timestamp,username,from,like_count,replies{id,text,timestamp,username,from}";

interface IgProfile {
  id?: string;
  user_id?: string | number;
  username?: string;
  name?: string;
  /** "BUSINESS" or "MEDIA_CREATOR". */
  account_type?: string;
  profile_picture_url?: string;
  followers_count?: number;
}

function appKeys(): { appId: string; appSecret: string } {
  const c = config();
  if (!c.instagramAppId || !c.instagramAppSecret) {
    throw new PlatformApiError("instagram", "Instagram app keys are missing: set INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET.");
  }
  return { appId: c.instagramAppId, appSecret: c.instagramAppSecret };
}

const igUserId = (account: StoredAccount) => account.extra.igUserId ?? account.externalId;

function selfOf(account: StoredAccount): SelfIdentity {
  return {
    ids: [igUserId(account), account.externalId, account.extra.igScopedId].filter((id): id is string => Boolean(id)),
    usernames: account.handle ? [account.handle.replace(/^@/, "")] : [],
  };
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** Insights for one UTC day: [00:00, next 00:00) as unix seconds (until is exclusive). */
function dayWindow(day: DateKey): Query {
  return { since: unixDayStart(day), until: Math.min(unixDayStart(addDays(day, 1)), nowSeconds()) };
}

function totalsOf(result: InsightsResult): Partial<Record<string, number | null>> {
  const out: Partial<Record<string, number | null>> = {};
  for (const metric of IG_DAILY_METRICS) out[metric] = totalValue(result.byName.get(metric));
  return out;
}

function asError(err: unknown): PlatformApiError {
  return err instanceof PlatformApiError ? err : new PlatformApiError("instagram", err instanceof Error ? err.message : String(err));
}

// ---------------------------------------------------------------------------
// Publishing
// ---------------------------------------------------------------------------

/** What Instagram accepts, added to a "couldn't process" error. */
const FEED_MEDIA_RULES = "Images must be JPEG between 4:5 and 1.91:1; videos MP4/MOV (H.264, AAC).";
const STORY_MEDIA_RULES = "Story images must be JPEG up to 8 MB; story videos MP4/MOV (H.264 or HEVC, AAC), 3 to 60 seconds, at most 1920 pixels wide.";

/**
 * Waits for a media container to be ready. Meta suggests polling about once
 * a minute for up to five minutes; a serverless request can't wait that long,
 * so this polls faster with a bounded wait and fails with a clear message.
 */
async function waitForContainer(
  token: string,
  containerId: string,
  maxMs: number,
  what: string,
  rules = FEED_MEDIA_RULES,
): Promise<void> {
  const deadline = Date.now() + maxMs;
  let delay = 1_500;
  for (;;) {
    const res = await graphGet<{ status_code?: string }>("instagram", igGraph(containerId), {
      ...igAuth(token),
      fields: "status_code",
    });
    switch (res.status_code) {
      case "FINISHED":
      case "PUBLISHED":
        return;
      case "ERROR": {
        const detail = await bestEffort(
          graphGet<{ status?: string }>("instagram", igGraph(containerId), { ...igAuth(token), fields: "status" }),
          {} as { status?: string },
        );
        throw new PlatformApiError(
          "instagram",
          `Instagram couldn't process the ${what}${detail.status ? ` (${detail.status})` : ""}. ${rules}`,
        );
      }
      case "EXPIRED":
        throw new PlatformApiError("instagram", `The Instagram upload of the ${what} expired before it was published. Try again.`);
    }
    if (Date.now() + delay > deadline) {
      throw new PlatformApiError(
        "instagram",
        `Instagram was still processing the ${what} after ${Math.round(maxMs / 1000)} seconds. Try publishing again in a few minutes.`,
      );
    }
    await sleep(delay);
    delay = Math.min(Math.round(delay * 1.5), 5_000);
  }
}

async function createContainer(token: string, userId: string, params: Query): Promise<string> {
  const res = await graphPost<{ id?: string }>("instagram", igGraph(`${userId}/media`), { ...igAuth(token), ...params }, 60_000);
  if (!res?.id) throw new PlatformApiError("instagram", "Instagram didn't return a media container id.");
  return res.id;
}

async function buildContainer(token: string, userId: string, plan: IgPublishPlan): Promise<string> {
  switch (plan.kind) {
    case "image": {
      const id = await createContainer(token, userId, instagramContainerParams(plan));
      await waitForContainer(token, id, IMAGE_WAIT_MS, "image");
      return id;
    }
    case "reel": {
      const id = await createContainer(token, userId, instagramContainerParams(plan));
      await waitForContainer(token, id, VIDEO_WAIT_MS, "video");
      return id;
    }
    case "story": {
      let id: string;
      try {
        id = await createContainer(token, userId, instagramContainerParams(plan));
      } catch (err) {
        // Creator accounts get "(#10) The user is not an Instagram Business".
        const e = asError(err);
        if (isNotBusinessError(e.message)) throw new PlatformApiError("instagram", IG_STORY_BUSINESS_ONLY, e.status);
        throw e;
      }
      if (plan.mediaType === "video") await waitForContainer(token, id, VIDEO_WAIT_MS, "story video", STORY_MEDIA_RULES);
      else await waitForContainer(token, id, IMAGE_WAIT_MS, "story image", STORY_MEDIA_RULES);
      return id;
    }
    case "carousel": {
      const caption = plan.caption || undefined;
      const children = await mapLimit(plan.children, 3, (child) =>
        createContainer(
          token,
          userId,
          child.type === "image"
            ? { image_url: child.url, is_carousel_item: true }
            : { media_type: "VIDEO", video_url: child.url, is_carousel_item: true },
        ),
      );
      // Every item must be ready before the carousel itself can be created.
      await Promise.all(
        children.map((id, i) =>
          plan.children[i].type === "video"
            ? waitForContainer(token, id, VIDEO_WAIT_MS, `video in item ${i + 1}`)
            : waitForContainer(token, id, IMAGE_WAIT_MS, `image in item ${i + 1}`),
        ),
      );
      const id = await createContainer(token, userId, { media_type: "CAROUSEL", children: children.join(","), caption });
      await waitForContainer(token, id, IMAGE_WAIT_MS, "carousel");
      return id;
    }
  }
}

/**
 * Stories need a business account. The type saved at connect says so when
 * it's "BUSINESS"; otherwise (unknown, or a creator account that may have
 * switched since) ask Instagram now. If that check itself fails, go ahead
 * and let Meta's own error decide.
 */
async function assertCanPublishStories(account: StoredAccount): Promise<void> {
  if (isInstagramBusiness(account.extra.igAccountType) === true) return;
  const me = await bestEffort(
    graphGet<{ account_type?: string }>("instagram", igGraph("me"), { ...igAuth(account.accessToken), fields: "account_type" }),
    {} as { account_type?: string },
  );
  if (isInstagramBusiness(me.account_type) === false) throw new PlatformApiError("instagram", IG_STORY_BUSINESS_ONLY);
}

// ---------------------------------------------------------------------------
// Adapter
// ---------------------------------------------------------------------------

export const instagramAdapter: PlatformAdapter = {
  platform: "instagram",
  isConfigured: () => flags.platformApp("instagram"),
  scopes: SCOPES,
  usesPkce: false,

  authorizeUrl({ state, redirectUri, chooseAccount }) {
    const { appId } = appKeys();
    return withQuery(AUTHORIZE_URL, {
      client_id: appId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: SCOPES.join(","),
      state,
      // "Add another account": make Instagram ask for credentials instead of
      // silently reusing the account that's logged in.
      force_reauth: chooseAccount ? "true" : undefined,
    });
  },

  async exchangeCode({ code, redirectUri }): Promise<ConnectResult[]> {
    const { appId, appSecret } = appKeys();

    let body: unknown;
    try {
      body = await requestJson<unknown>("instagram", CODE_EXCHANGE_URL, {
        method: "POST",
        form: {
          client_id: appId,
          client_secret: appSecret,
          grant_type: "authorization_code",
          redirect_uri: redirectUri,
          code: cleanInstagramCode(code),
        },
      });
    } catch (err) {
      const e = asError(err);
      // api.instagram.com answers { error_message }, which the generic parser doesn't read.
      if (/API returned \d+$/.test(e.message)) {
        throw new PlatformApiError(
          "instagram",
          "Instagram didn't accept the sign-in code (codes work once and expire after an hour, and the redirect URI must match the app settings). Try connecting again.",
          e.status,
        );
      }
      throw e;
    }
    const short = parseInstagramCodeResponse(body);
    if (!short) throw new PlatformApiError("instagram", "Instagram's sign-in response had no access token.");

    const long = await graphGet<{ access_token?: string; expires_in?: number }>("instagram", LONG_LIVED_URL, {
      grant_type: "ig_exchange_token",
      client_secret: appSecret,
      access_token: short.accessToken,
    });
    if (!long.access_token) throw new PlatformApiError("instagram", "Instagram didn't return a long-lived token.");

    const raw = await graphGet<IgProfile & { data?: IgProfile[] }>("instagram", igGraph("me"), {
      ...igAuth(long.access_token),
      fields: "id,user_id,username,name,account_type,profile_picture_url,followers_count",
    });
    const me: IgProfile = Array.isArray(raw.data) && raw.data[0] ? raw.data[0] : raw;
    const userId = me.user_id !== undefined && me.user_id !== null ? String(me.user_id) : me.id;
    if (!userId) throw new PlatformApiError("instagram", "Instagram didn't return the account id.");

    return [
      {
        tokens: {
          accessToken: long.access_token,
          refreshToken: null,
          expiresAt: new Date(Date.now() + (long.expires_in ?? DEFAULT_TOKEN_SECONDS) * 1000),
          scopes: short.permissions.length > 0 ? short.permissions : SCOPES,
        },
        profile: {
          externalId: userId,
          name: me.name || me.username || "Instagram account",
          handle: me.username ?? null,
          avatarUrl: me.profile_picture_url ?? null,
          extra: {
            igUserId: userId,
            ...(me.id ? { igScopedId: me.id } : {}),
            // Stories need a business account; checked again at publish time when it isn't one.
            ...(me.account_type ? { igAccountType: me.account_type } : {}),
          },
        },
      },
    ];
  },

  async refreshTokens(account): Promise<TokenSet | null> {
    const expires = account.tokenExpiresAt?.getTime();
    if (!expires) return null;
    const now = Date.now();
    if (expires <= now) {
      throw new PlatformApiError("instagram", "The Instagram access token has expired. Reconnect Instagram.", 401, true);
    }
    if (expires - now > REFRESH_WINDOW_MS) return null;
    try {
      // Only tokens at least 24 hours old can be refreshed; inside the last
      // 10 days of a 60-day token that always holds.
      const res = await graphGet<{ access_token?: string; expires_in?: number }>("instagram", REFRESH_URL, {
        grant_type: "ig_refresh_token",
        access_token: account.accessToken,
      });
      if (!res.access_token) return null;
      return { accessToken: res.access_token, expiresAt: new Date(now + (res.expires_in ?? DEFAULT_TOKEN_SECONDS) * 1000) };
    } catch (err) {
      if (err instanceof PlatformApiError && err.authError) throw err;
      // The current token still works; try again on the next call.
      return null;
    }
  },

  async fetchDailyMetrics(account, since, until) {
    const today = dateKey(new Date());
    const yesterday = addDays(today, -1);
    const oldest = addDays(today, -INSIGHTS_RETENTION_DAYS);
    const from = since < oldest ? oldest : since;
    const to = until > today ? today : until;
    if (from > to) return [];

    const userId = igUserId(account);
    const auth = igAuth(account.accessToken);
    const insightsUrl = igGraph(`${userId}/insights`);
    const days = daysBetween(from, to);
    const followWindowStart = addDays(today, -FOLLOWER_COUNT_DAYS);
    const noInsights: InsightsResult = { byName: new Map(), unsupported: new Set() };

    const [profile, media, follows] = await Promise.all([
      graphGet<{ followers_count?: number }>("instagram", igGraph(userId), { ...auth, fields: "followers_count" }),
      fetchPaged<{ id: string; timestamp?: string }>(
        "instagram",
        withQuery(igGraph(`${userId}/media`), { ...auth, fields: "id,timestamp", limit: 100 }),
        {
          maxPages: 5,
          stop: (m) => {
            const day = dayOf(m.timestamp);
            return day !== null && day < from;
          },
        },
      ),
      // New followers per day; only for accounts with 100+ followers.
      optional(
        fetchInsights("instagram", insightsUrl, ["follower_count"], {
          ...auth,
          period: "day",
          since: unixDayStart(from > followWindowStart ? from : followWindowStart),
          until: unixDayStart(today),
        }),
        noInsights,
      ),
    ]);

    // Day totals: metric_type=total_value gives one number per request
    // window, so one request per day. The first day finds which metrics Meta
    // still accepts; the rest reuse that list.
    const totals = new Map<DateKey, Partial<Record<string, number | null>>>();
    const metrics = [...IG_DAILY_METRICS];
    const dayParams = (day: DateKey): Query => ({ ...auth, period: "day", metric_type: "total_value", ...dayWindow(day) });
    const first = await fetchInsights("instagram", insightsUrl, metrics, dayParams(days[0]));
    totals.set(days[0], totalsOf(first));
    const supported = metrics.filter((m) => !first.unsupported.has(m));
    await mapLimit(days.slice(1), 4, async (day) => {
      totals.set(day, totalsOf(await fetchInsights("instagram", insightsUrl, supported, dayParams(day))));
    });

    // Followers: today's total on the newest day, walked back with daily new
    // follows. Meta's follower_count doesn't subtract unfollows, so earlier
    // days are a close estimate; without it they stay unknown.
    const current = typeof profile.followers_count === "number" ? profile.followers_count : null;
    const newFollows = fillTrailingDays(seriesByDay(follows.byName.get("follower_count")), yesterday);
    const walked = walkBackFollowers(current, yesterday, newFollows, from);
    const posts = countByDay(
      media.map((m) => m.timestamp),
      from,
      to,
    );

    return days.map((day) =>
      igDailyMetric(account.id, day, totals.get(day) ?? {}, {
        postsPublished: posts.get(day) ?? 0,
        followers: followersOn(day, walked, current, yesterday),
      }),
    );
  },

  async fetchTopPosts(account, limit) {
    const userId = igUserId(account);
    const auth = igAuth(account.accessToken);
    const media = await fetchPaged<RawIgMedia>(
      "instagram",
      withQuery(igGraph(`${userId}/media`), { ...auth, fields: MEDIA_FIELDS, limit: 50 }),
      { maxPages: 2 },
    );
    const ranked = rankTopPosts(
      media.map((m) => igMediaToTopPost(account.id, m)),
      limit,
    );
    // Views for the top few (a "views" insight per media).
    const head = await mapLimit(ranked.slice(0, 10), 3, async (post) => {
      const result = await bestEffort(fetchInsights("instagram", igGraph(`${post.id}/insights`), ["views"], auth), null);
      return { ...post, views: result ? totalValue(result.byName.get("views")) : null };
    });
    return [...head, ...ranked.slice(10)];
  },

  async fetchInbox(account) {
    const userId = igUserId(account);
    const auth = igAuth(account.accessToken);
    const self = selfOf(account);

    const recent = await graphGet<{ data?: RawIgMedia[] }>("instagram", igGraph(`${userId}/media`), {
      ...auth,
      fields: "id,caption,permalink,timestamp,comments_count",
      limit: 10,
    });
    const withComments = (recent.data ?? []).filter((m) => (m.comments_count ?? 0) > 0);
    let commentError: unknown = null;
    const commentItems = await mapLimit(withComments, 4, async (media) => {
      try {
        const res = await graphGet<{ data?: RawIgComment[] }>("instagram", igGraph(`${media.id}/comments`), {
          ...auth,
          fields: COMMENT_FIELDS,
          limit: 25,
        });
        return (res.data ?? [])
          .map((c) => igCommentToInboxItem(account.id, c, media, self))
          .filter((item): item is InboxItem => item !== null);
      } catch (err) {
        if (!isRequestRejected(err)) throw err;
        commentError ??= err;
        return [];
      }
    });
    // Every post refused its comments: a permission problem worth showing.
    if (commentError && commentItems.every((list) => list.length === 0)) throw commentError;

    let messageItems: InboxItem[] = [];
    try {
      const conversations = await fetchConversations("instagram", {
        listUrl: igGraph(`${userId}/conversations`),
        auth,
        node: igGraph,
        platformParam: "instagram",
      });
      messageItems = conversations
        .map((c) => conversationToInboxItem(account.id, "instagram", c, self))
        .filter((item): item is InboxItem => item !== null);
    } catch (err) {
      if (err instanceof PlatformApiError && err.authError) throw err;
      // DMs need instagram_business_manage_messages and "Allow access to
      // messages" in the Instagram app; comments still show without them.
      console.warn(`[instagram] direct messages unavailable: ${asError(err).message}`);
    }

    return sortInbox([...commentItems.flat(), ...messageItems]);
  },

  async reply(account, item, text) {
    const body = text.trim();
    if (!body) throw new PlatformApiError("instagram", "Write a reply first.");
    const auth = igAuth(account.accessToken);

    if (item.kind === "message") {
      if (new TextEncoder().encode(body).length > MESSAGE_MAX_BYTES) {
        throw new PlatformApiError("instagram", `Instagram messages can be at most ${MESSAGE_MAX_BYTES} bytes.`);
      }
      try {
        await graphPostJson("instagram", igGraph(`${igUserId(account)}/messages`), auth, {
          recipient: { id: item.replyTarget },
          message: { text: body },
        });
      } catch (err) {
        const e = asError(err);
        if (e.authError) throw e;
        throw new PlatformApiError("instagram", messagingErrorMessage("instagram", e.message), e.status);
      }
      return;
    }

    if ([...body].length > COMMENT_MAX_CHARS) {
      throw new PlatformApiError("instagram", `Instagram comments can be at most ${COMMENT_MAX_CHARS} characters.`);
    }
    // Replies always attach to the top-level comment.
    await graphPost("instagram", igGraph(`${item.replyTarget}/replies`), { ...auth, message: body });
  },

  async publish(account, input) {
    let plan: IgPublishPlan;
    try {
      plan = planInstagramPublish(input.text, input.media, input.format ?? "post");
    } catch (err) {
      throw asError(err);
    }
    const userId = igUserId(account);
    const token = account.accessToken;
    if (plan.kind === "story") await assertCanPublishStories(account);

    const creationId = await buildContainer(token, userId, plan);
    const published = await graphPost<{ id?: string }>(
      "instagram",
      igGraph(`${userId}/media_publish`),
      { ...igAuth(token), creation_id: creationId },
      60_000,
    );
    if (!published?.id) throw new PlatformApiError("instagram", "Instagram didn't confirm the post.");

    const details = await bestEffort(
      graphGet<{ permalink?: string }>("instagram", igGraph(published.id), { ...igAuth(token), fields: "permalink" }),
      {} as { permalink?: string },
    );
    return { externalId: published.id, url: details.permalink ?? null };
  },
};
