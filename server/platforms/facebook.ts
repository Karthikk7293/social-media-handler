import "server-only";
import { config, flags } from "../env";
import { addDays, dateKey } from "../../lib/range";
import type { DateKey, InboxItem } from "../../lib/types";
import { PlatformApiError, type ConnectResult, type PlatformAdapter, type PublishOutput, type StoredAccount } from "./adapter";
import { requestJson, withQuery } from "./http";
import {
  bestEffort,
  fbAuth,
  fbGraph,
  fbVideoGraph,
  fetchConversations,
  fetchInsights,
  fetchPaged,
  graphGet,
  graphPost,
  graphPostJson,
  graphVersion,
  isRequestRejected,
  mapLimit,
  optional,
  sleep,
  type Query,
} from "./meta-graph";
import {
  FB_PAGE_METRICS,
  absoluteFacebookUrl,
  chunkRange,
  conversationToInboxItem,
  dayOf,
  fbCommentToInboxItem,
  fbDailyMetrics,
  fbPostStatsByDay,
  fbPostToTopPost,
  fbStoryRequests,
  fbVideoUploadState,
  isRuploadUrl,
  messagingErrorMessage,
  planFacebookPublish,
  rankTopPosts,
  selectPages,
  seriesByDay,
  sortInbox,
  totalValue,
  unixDayStart,
  type FbPublishPlan,
  type RawFbComment,
  type RawFbPost,
  type RawFbVideoStatus,
  type RawPage,
} from "./meta-mapping";

/**
 * Facebook Pages through Facebook Login and the Graph API
 * (graph.facebook.com). Each Page the user grants becomes its own connected
 * account with a Page access token; Page tokens made from a long-lived user
 * token don't expire. Docs: https://developers.facebook.com/documentation/pages-api
 * Stories: https://developers.facebook.com/docs/page-stories-api (needs
 * pages_manage_posts, pages_read_engagement and pages_show_list, all requested below).
 */

const SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "pages_read_user_content",
  "pages_manage_engagement",
  "read_insights",
  "pages_messaging",
  // pages_messaging depends on it; Messenger conversations need it.
  "pages_manage_metadata",
  // Lists Pages owned through a business portfolio; added by default to the
  // "Manage everything on your Page" use case.
  "business_management",
];

/** Page insights allow 90 days per since/until request and keep 2 years. */
const INSIGHTS_CHUNK_DAYS = 90;
const INSIGHTS_RETENTION_DAYS = 730;
const MESSAGE_MAX_CHARS = 2000;
const COMMENT_MAX_CHARS = 8000;
/** How long to wait for Facebook to fetch a story video before finishing it anyway. */
const STORY_UPLOAD_WAIT_MS = 60_000;

const POST_STATS_FIELDS = "id,created_time,shares,reactions.limit(0).summary(true),comments.limit(0).summary(true)";
const TOP_POST_FIELDS = `id,message,created_time,permalink_url,full_picture,shares,reactions.limit(0).summary(true),comments.limit(0).summary(true)`;
const COMMENT_FIELDS = "id,message,created_time,permalink_url,from{id,name},comments.limit(10){id,message,created_time,from{id,name}}";

function appKeys(): { appId: string; appSecret: string } {
  const c = config();
  if (!c.facebookAppId || !c.facebookAppSecret) {
    throw new PlatformApiError("facebook", "Facebook app keys are missing: set FACEBOOK_APP_ID and FACEBOOK_APP_SECRET.");
  }
  return { appId: c.facebookAppId, appSecret: c.facebookAppSecret };
}

/** Optional settings only this adapter reads. */
function optionalEnv(name: "FACEBOOK_PAGE_ID" | "FACEBOOK_LOGIN_CONFIG_ID"): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

const pageIdOf = (account: StoredAccount) => account.extra.pageId ?? account.externalId;

const nowSeconds = () => Math.floor(Date.now() / 1000);

function asError(err: unknown): PlatformApiError {
  return err instanceof PlatformApiError ? err : new PlatformApiError("facebook", err instanceof Error ? err.message : String(err));
}

async function permalinkOf(id: string, auth: Query): Promise<string> {
  const res = await bestEffort(
    graphGet<{ permalink_url?: string }>("facebook", fbGraph(id), { ...auth, fields: "permalink_url" }),
    {} as { permalink_url?: string },
  );
  return absoluteFacebookUrl(res.permalink_url) ?? `https://www.facebook.com/${id}`;
}

async function publishPlan(pageId: string, auth: Query, plan: FbPublishPlan): Promise<PublishOutput> {
  switch (plan.kind) {
    case "text": {
      const res = await graphPost<{ id?: string }>("facebook", fbGraph(`${pageId}/feed`), {
        ...auth,
        message: plan.message,
        link: plan.link ?? undefined,
      });
      if (!res?.id) throw new PlatformApiError("facebook", "Facebook didn't confirm the post.");
      return { externalId: res.id, url: await permalinkOf(res.id, auth) };
    }
    case "photo": {
      const res = await graphPost<{ id?: string; post_id?: string }>(
        "facebook",
        fbGraph(`${pageId}/photos`),
        { ...auth, url: plan.url, caption: plan.caption || undefined, published: true },
        60_000,
      );
      const postId = res?.post_id ?? res?.id;
      if (!postId) throw new PlatformApiError("facebook", "Facebook didn't confirm the photo post.");
      return { externalId: postId, url: await permalinkOf(postId, auth) };
    }
    case "photos": {
      // Upload each photo unpublished, then one feed post that attaches them all.
      const photoIds = await mapLimit(plan.urls, 3, async (url) => {
        const res = await graphPost<{ id?: string }>("facebook", fbGraph(`${pageId}/photos`), { ...auth, url, published: false }, 60_000);
        if (!res?.id) throw new PlatformApiError("facebook", "Facebook didn't accept one of the photos.");
        return res.id;
      });
      const params: Query = { ...auth, message: plan.message || undefined };
      photoIds.forEach((id, i) => {
        params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id });
      });
      const res = await graphPost<{ id?: string }>("facebook", fbGraph(`${pageId}/feed`), params);
      if (!res?.id) throw new PlatformApiError("facebook", "Facebook didn't confirm the post.");
      return { externalId: res.id, url: await permalinkOf(res.id, auth) };
    }
    case "video": {
      // Facebook fetches the file from the (Cloudinary) URL and processes it
      // in the background; the post appears once processing finishes.
      const res = await graphPost<{ id?: string }>(
        "facebook",
        fbVideoGraph(`${pageId}/videos`),
        { ...auth, file_url: plan.url, description: plan.description || undefined },
        120_000,
      );
      if (!res?.id) throw new PlatformApiError("facebook", "Facebook didn't accept the video.");
      return { externalId: res.id, url: await permalinkOf(res.id, auth) };
    }
    case "photo-story":
      return publishPhotoStory(pageId, auth, plan.url);
    case "video-story":
      return publishVideoStory(pageId, auth, plan.url);
  }
}

/** The story's link, from the Page's stories list (best effort: null when it isn't there yet). */
async function storyOutput(postId: string, pageId: string, auth: Query): Promise<PublishOutput> {
  const res = await bestEffort(
    graphGet<{ data?: { post_id?: string | number; url?: string }[] }>("facebook", fbGraph(`${pageId}/stories`), {
      ...auth,
      fields: "post_id,url",
      limit: 10,
    }),
    { data: [] },
  );
  const match = (res.data ?? []).find((story) => String(story.post_id) === postId);
  return { externalId: postId, url: absoluteFacebookUrl(match?.url) };
}

/** Upload the photo unpublished, then publish it as a story. */
async function publishPhotoStory(pageId: string, auth: Query, url: string): Promise<PublishOutput> {
  const photo = await graphPost<{ id?: string }>("facebook", fbGraph(`${pageId}/photos`), { ...auth, ...fbStoryRequests.photoUpload(url) }, 60_000);
  if (!photo?.id) throw new PlatformApiError("facebook", "Facebook didn't accept the story photo.");
  const res = await graphPost<{ success?: boolean; post_id?: string | number }>(
    "facebook",
    fbGraph(`${pageId}/photo_stories`),
    { ...auth, ...fbStoryRequests.photoStory(photo.id) },
    60_000,
  );
  if (!res?.post_id) throw new PlatformApiError("facebook", "Facebook didn't confirm the story.");
  return storyOutput(String(res.post_id), pageId, auth);
}

/**
 * Start a video story upload, let Facebook fetch the hosted file through
 * rupload.facebook.com, wait (bounded) until it has the bytes, then finish.
 */
async function publishVideoStory(pageId: string, auth: Query, fileUrl: string): Promise<PublishOutput> {
  const start = await graphPost<{ video_id?: string; upload_url?: string }>(
    "facebook",
    fbGraph(`${pageId}/video_stories`),
    { ...auth, ...fbStoryRequests.videoStart() },
  );
  const videoId = start?.video_id;
  if (!videoId) throw new PlatformApiError("facebook", "Facebook didn't start the story upload.");
  // The Page token goes to this URL in a header, so it must be Meta's upload host.
  if (!isRuploadUrl(start.upload_url)) throw new PlatformApiError("facebook", "Facebook didn't return an upload address for the story.");

  const token = typeof auth.access_token === "string" ? auth.access_token : "";
  const uploaded = await requestJson<{ success?: boolean }>("facebook", start.upload_url, {
    method: "POST",
    headers: fbStoryRequests.hostedUploadHeaders(token, fileUrl),
    timeoutMs: 120_000,
  });
  if (uploaded && uploaded.success === false) throw new PlatformApiError("facebook", "Facebook couldn't fetch the story video.");

  await waitForStoryUpload(videoId, auth);

  const res = await graphPost<{ success?: boolean; post_id?: string | number }>(
    "facebook",
    fbGraph(`${pageId}/video_stories`),
    { ...auth, ...fbStoryRequests.videoFinish(videoId) },
    60_000,
  );
  if (!res?.post_id) throw new PlatformApiError("facebook", "Facebook didn't confirm the story.");
  return storyOutput(String(res.post_id), pageId, auth);
}

/** Polls the video's upload status; stops on an error, or quietly after the wait so finish can decide. */
async function waitForStoryUpload(videoId: string, auth: Query): Promise<void> {
  const deadline = Date.now() + STORY_UPLOAD_WAIT_MS;
  let delay = 1_500;
  for (;;) {
    const raw = await bestEffort(graphGet<RawFbVideoStatus>("facebook", fbGraph(videoId), { ...auth, fields: "status" }), null);
    const { state, error } = fbVideoUploadState(raw);
    if (state === "uploaded") return;
    if (state === "error") {
      throw new PlatformApiError(
        "facebook",
        `Facebook couldn't use the story video${error ? ` (${error})` : ""}. Story videos must be MP4, 3 to 60 seconds; 9:16 at 1080×1920 works best.`,
      );
    }
    if (Date.now() + delay > deadline) return;
    await sleep(delay);
    delay = Math.min(Math.round(delay * 1.5), 5_000);
  }
}

export const facebookAdapter: PlatformAdapter = {
  platform: "facebook",
  isConfigured: () => flags.platformApp("facebook"),
  scopes: SCOPES,
  usesPkce: false,

  authorizeUrl({ state, redirectUri, chooseAccount }) {
    const { appId } = appKeys();
    // Facebook Login for Business apps can use a saved configuration instead of a scope list.
    const configId = optionalEnv("FACEBOOK_LOGIN_CONFIG_ID");
    return withQuery(`https://www.facebook.com/${graphVersion()}/dialog/oauth`, {
      client_id: appId,
      redirect_uri: redirectUri,
      state,
      response_type: "code",
      ...(configId ? { config_id: configId } : { scope: SCOPES.join(",") }),
      // "Add another account": ask again for what was granted, so the Page
      // picker shows instead of silently reusing the earlier choice.
      auth_type: chooseAccount ? "reauthorize" : undefined,
    });
  },

  async exchangeCode({ code, redirectUri }): Promise<ConnectResult[]> {
    const { appId, appSecret } = appKeys();
    const short = await graphGet<{ access_token?: string }>("facebook", fbGraph("oauth/access_token"), {
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: redirectUri,
      code,
    });
    if (!short.access_token) throw new PlatformApiError("facebook", "Facebook didn't return an access token.");

    // A long-lived user token makes Page tokens that don't expire.
    const long = await graphGet<{ access_token?: string }>("facebook", fbGraph("oauth/access_token"), {
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: short.access_token,
    });
    if (!long.access_token) throw new PlatformApiError("facebook", "Facebook didn't return a long-lived token.");
    const userAuth = fbAuth(long.access_token);

    const [pages, permissions] = await Promise.all([
      fetchPaged<RawPage>(
        "facebook",
        withQuery(fbGraph("me/accounts"), { ...userAuth, fields: "id,name,username,access_token,picture{url}", limit: 100 }),
        { maxPages: 5 },
      ),
      optional(graphGet<{ data?: { permission?: string; status?: string }[] }>("facebook", fbGraph("me/permissions"), userAuth), {
        data: [],
      }),
    ]);

    let selected: RawPage[];
    try {
      selected = selectPages(pages, optionalEnv("FACEBOOK_PAGE_ID"));
    } catch (err) {
      throw asError(err);
    }
    const granted = (permissions.data ?? [])
      .filter((p) => p.status === "granted" && typeof p.permission === "string")
      .map((p) => p.permission as string);

    return selected.map((page) => ({
      tokens: {
        accessToken: page.access_token as string,
        refreshToken: null,
        expiresAt: null,
        scopes: granted.length > 0 ? granted : SCOPES,
      },
      profile: {
        externalId: page.id,
        name: page.name || "Facebook Page",
        handle: page.username ?? null,
        avatarUrl: page.picture?.data?.url ?? null,
        extra: { pageId: page.id },
      },
    }));
  },

  // Page tokens from a long-lived user token don't expire. If one is revoked,
  // requestJson flags Meta's error 190 and the account is marked for reconnect.
  refreshTokens: async () => null,

  async fetchDailyMetrics(account, since, until) {
    const today = dateKey(new Date());
    const yesterday = addDays(today, -1);
    const oldest = addDays(today, -INSIGHTS_RETENTION_DAYS);
    const from = since < oldest ? oldest : since;
    const to = until > today ? today : until;
    if (from > to) return [];

    const pageId = pageIdOf(account);
    const auth = fbAuth(account.accessToken);
    const metrics = Object.values(FB_PAGE_METRICS);

    const [page, chunks, posts] = await Promise.all([
      graphGet<{ followers_count?: number; fan_count?: number }>("facebook", fbGraph(pageId), {
        ...auth,
        fields: "followers_count,fan_count",
      }),
      mapLimit(chunkRange(from, to, INSIGHTS_CHUNK_DAYS), 2, (chunk) =>
        fetchInsights("facebook", fbGraph(`${pageId}/insights`), metrics, {
          ...auth,
          period: "day",
          since: unixDayStart(chunk.since),
          until: Math.min(unixDayStart(addDays(chunk.until, 1)), nowSeconds()),
        }),
      ),
      fetchPaged<RawFbPost>(
        "facebook",
        withQuery(fbGraph(`${pageId}/published_posts`), {
          ...auth,
          fields: POST_STATS_FIELDS,
          since: unixDayStart(from),
          until: unixDayStart(addDays(to, 1)),
          limit: 100,
        }),
        {
          maxPages: 5,
          stop: (p) => {
            const day = dayOf(p.created_time);
            return day !== null && day < from;
          },
        },
      ),
    ]);

    // Merge the chunks: metric -> day -> value. A metric counts as removed
    // only if every chunk refused it.
    const series = new Map<string, Map<DateKey, number>>();
    for (const chunk of chunks) {
      for (const [name, entry] of chunk.byName) {
        const merged = series.get(name) ?? new Map<DateKey, number>();
        for (const [day, value] of seriesByDay(entry)) merged.set(day, value);
        series.set(name, merged);
      }
    }
    const unsupported = new Set(metrics.filter((m) => chunks.every((c) => c.unsupported.has(m))));
    const currentFollowers =
      typeof page.followers_count === "number" ? page.followers_count : typeof page.fan_count === "number" ? page.fan_count : null;

    return fbDailyMetrics({
      accountId: account.id,
      since: from,
      until: to,
      series,
      unsupported,
      posts: fbPostStatsByDay(posts, from, to),
      currentFollowers,
      anchorDay: yesterday,
    });
  },

  async fetchTopPosts(account, limit) {
    const pageId = pageIdOf(account);
    const auth = fbAuth(account.accessToken);
    const posts = await fetchPaged<RawFbPost>(
      "facebook",
      withQuery(fbGraph(`${pageId}/published_posts`), { ...auth, fields: TOP_POST_FIELDS, limit: 50 }),
      { maxPages: 2 },
    );
    const ranked = rankTopPosts(
      posts.map((p) => fbPostToTopPost(account.id, p)),
      limit,
    );
    // Views for the top few: post_media_view replaced post_impressions in Nov 2025.
    const head = await mapLimit(ranked.slice(0, 10), 3, async (post) => {
      const result = await bestEffort(
        fetchInsights("facebook", fbGraph(`${post.id}/insights`), ["post_media_view"], { ...auth, period: "lifetime" }),
        null,
      );
      return { ...post, views: result ? totalValue(result.byName.get("post_media_view")) : null };
    });
    return [...head, ...ranked.slice(10)];
  },

  async fetchInbox(account) {
    const pageId = pageIdOf(account);
    const auth = fbAuth(account.accessToken);

    const recent = await graphGet<{ data?: RawFbPost[] }>("facebook", fbGraph(`${pageId}/published_posts`), {
      ...auth,
      fields: "id,message,permalink_url,created_time,comments.limit(0).summary(true)",
      limit: 10,
    });
    const withComments = (recent.data ?? []).filter((p) => (p.comments?.summary?.total_count ?? 0) > 0);
    let commentError: unknown = null;
    const commentItems = await mapLimit(withComments, 4, async (post) => {
      try {
        const res = await graphGet<{ data?: RawFbComment[] }>("facebook", fbGraph(`${post.id}/comments`), {
          ...auth,
          fields: COMMENT_FIELDS,
          filter: "toplevel",
          order: "reverse_chronological",
          limit: 25,
        });
        return (res.data ?? [])
          .map((c) => fbCommentToInboxItem(account.id, c, post, pageId))
          .filter((item): item is InboxItem => item !== null);
      } catch (err) {
        if (!isRequestRejected(err)) throw err;
        commentError ??= err;
        return [];
      }
    });
    if (commentError && commentItems.every((list) => list.length === 0)) throw commentError;

    let messageItems: InboxItem[] = [];
    try {
      const conversations = await fetchConversations("facebook", {
        listUrl: fbGraph(`${pageId}/conversations`),
        auth,
        node: fbGraph,
        platformParam: "messenger",
      });
      messageItems = conversations
        .map((c) => conversationToInboxItem(account.id, "facebook", c, { ids: [pageId], usernames: [] }))
        .filter((item): item is InboxItem => item !== null);
    } catch (err) {
      if (err instanceof PlatformApiError && err.authError) throw err;
      // Messenger needs pages_messaging + pages_manage_metadata; comments still show without them.
      console.warn(`[facebook] Messenger conversations unavailable: ${asError(err).message}`);
    }

    return sortInbox([...commentItems.flat(), ...messageItems]);
  },

  async reply(account, item, text) {
    const body = text.trim();
    if (!body) throw new PlatformApiError("facebook", "Write a reply first.");
    const auth = fbAuth(account.accessToken);

    if (item.kind === "message") {
      if ([...body].length > MESSAGE_MAX_CHARS) {
        throw new PlatformApiError("facebook", `Messenger messages can be at most ${MESSAGE_MAX_CHARS} characters.`);
      }
      try {
        await graphPostJson("facebook", fbGraph(`${pageIdOf(account)}/messages`), auth, {
          recipient: { id: item.replyTarget },
          messaging_type: "RESPONSE",
          message: { text: body },
        });
      } catch (err) {
        const e = asError(err);
        if (e.authError) throw e;
        throw new PlatformApiError("facebook", messagingErrorMessage("facebook", e.message), e.status);
      }
      return;
    }

    if ([...body].length > COMMENT_MAX_CHARS) {
      throw new PlatformApiError("facebook", `Facebook comments can be at most ${COMMENT_MAX_CHARS} characters.`);
    }
    await graphPost("facebook", fbGraph(`${item.replyTarget}/comments`), { ...auth, message: body });
  },

  async publish(account, input) {
    let plan: FbPublishPlan;
    try {
      plan = planFacebookPublish(input.text, input.media, input.format ?? "post");
    } catch (err) {
      throw asError(err);
    }
    return publishPlan(pageIdOf(account), fbAuth(account.accessToken), plan);
  },
};
