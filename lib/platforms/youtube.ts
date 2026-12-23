import "server-only";
import { config } from "../env";
import { addDays, dateKey } from "../range";
import type { DailyMetric, DateKey, InboxItem, MediaItem, TopPost } from "../types";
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
  YOUTUBE_DESCRIPTION_MAX_BYTES,
  YOUTUBE_SCOPES,
  apiErrorMessage,
  buildYoutubeDailyMetrics,
  cleanYoutubeText,
  expiresAtFrom,
  isAllowedMediaUrl,
  mapYoutubeCommentThreads,
  mapYoutubeTopPosts,
  missingScopes,
  needsRefresh,
  parseScopes,
  pickThumbnail,
  readCapped,
  reportRows,
  utf8Bytes,
  videoMimeType,
  youtubeTitle,
  youtubeVideosToTopPosts,
  youtubeWatchUrl,
  type YtAnalyticsReport,
  type YtCommentThread,
  type YtThumbnails,
  type YtVideo,
} from "./google-x-mapping";
import { requestJson, withQuery } from "./http";

/**
 * YouTube through Google OAuth 2.0 (the same Google Cloud OAuth client as
 * sign-in), the YouTube Data API v3 and the YouTube Analytics API v2.
 *
 * Docs:
 * - OAuth for web server apps: https://developers.google.com/identity/protocols/oauth2/web-server
 * - Data API: https://developers.google.com/youtube/v3/docs
 * - Analytics reports: https://developers.google.com/youtube/analytics/reference/reports/query
 * - Resumable uploads: https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol
 * - Quota costs: https://developers.google.com/youtube/v3/determine_quota_cost
 *
 * The Data API's default quota is 10,000 units a day per Google Cloud
 * project; list calls cost 1 unit and comments.insert 50. Uploads from a
 * project that hasn't passed YouTube's API audit are locked to private.
 */

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DATA_API = "https://www.googleapis.com/youtube/v3";
const ANALYTICS_URL = "https://youtubeanalytics.googleapis.com/v2/reports";
const UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos";

/** Refresh when the access token (1 hour) has less than this left. */
const REFRESH_WINDOW_MS = 2 * 60_000;
/** Videos are buffered in memory between Cloudinary and YouTube. Cloudinary's free plan caps videos at 100 MB anyway. */
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const MAX_VIDEO_MB = MAX_VIDEO_BYTES / (1024 * 1024);
/** Upload pages read when looking for videos published in a date range (50 per page, 1 quota unit each). */
const MAX_UPLOAD_PAGES = 10;
const TOP_POSTS_WINDOW_DAYS = 90;

interface GoogleTokenResponse {
  access_token: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
}

interface YtChannel {
  id: string;
  snippet?: { title?: string; customUrl?: string; thumbnails?: YtThumbnails };
  statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean };
  contentDetails?: { relatedPlaylists?: { uploads?: string } };
}

interface YtList<T> {
  items?: T[];
  nextPageToken?: string;
}

interface YtPlaylistItem {
  contentDetails?: { videoId?: string; videoPublishedAt?: string };
}

function credentials(): { clientId: string; clientSecret: string } {
  const { googleClientId, googleClientSecret } = config();
  if (!googleClientId || !googleClientSecret) {
    throw new PlatformApiError("youtube", "Google OAuth keys are missing: set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.");
  }
  return { clientId: googleClientId, clientSecret: googleClientSecret };
}

function bearer(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

function get<T>(account: StoredAccount, url: string): Promise<T> {
  return requestJson<T>("youtube", url, { headers: bearer(account.accessToken) });
}

function channelIdOf(account: StoredAccount): string {
  return account.extra.channelId ?? account.externalId;
}

async function getMyChannel(accessToken: string): Promise<YtChannel | null> {
  const data = await requestJson<YtList<YtChannel>>(
    "youtube",
    withQuery(`${DATA_API}/channels`, { part: "snippet,statistics,contentDetails", mine: true }),
    { headers: bearer(accessToken) },
  );
  return data.items?.[0] ?? null;
}

function uploadsPlaylistOf(account: StoredAccount, channel: YtChannel | null): string {
  const fromApi = channel?.contentDetails?.relatedPlaylists?.uploads;
  if (fromApi) return fromApi;
  if (account.extra.uploadsPlaylistId) return account.extra.uploadsPlaylistId;
  // A channel's uploads playlist is its id with "UC" swapped for "UU".
  return channelIdOf(account).replace(/^UC/, "UU");
}

function subscriberCount(channel: YtChannel | null): number | null {
  if (!channel || channel.statistics?.hiddenSubscriberCount) return null;
  const raw = channel.statistics?.subscriberCount;
  if (raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** Uploads newest first, stopping at the first page that's entirely older than `sinceIso`. */
async function recentUploads(account: StoredAccount, playlistId: string, sinceIso: string | null, maxPages = MAX_UPLOAD_PAGES) {
  const out: { videoId: string; publishedAt: string | null }[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    let data: YtList<YtPlaylistItem>;
    try {
      data = await get<YtList<YtPlaylistItem>>(
        account,
        withQuery(`${DATA_API}/playlistItems`, { part: "contentDetails", playlistId, maxResults: 50, pageToken }),
      );
    } catch (err) {
      // A channel that has never uploaded has no uploads playlist yet.
      if (err instanceof PlatformApiError && err.status === 404) return out;
      throw err;
    }
    const items = data.items ?? [];
    let older = 0;
    for (const item of items) {
      const videoId = item.contentDetails?.videoId;
      if (!videoId) continue;
      const publishedAt = item.contentDetails?.videoPublishedAt ?? null;
      if (sinceIso && publishedAt && publishedAt < sinceIso) {
        older++;
        continue;
      }
      out.push({ videoId, publishedAt });
    }
    if (!data.nextPageToken || (sinceIso && items.length > 0 && older === items.length)) break;
    pageToken = data.nextPageToken;
  }
  return out;
}

async function listVideos(account: StoredAccount, ids: string[], part = "snippet,statistics"): Promise<YtVideo[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  const out: YtVideo[] = [];
  for (let i = 0; i < unique.length; i += 50) {
    const data = await get<YtList<YtVideo>>(
      account,
      withQuery(`${DATA_API}/videos`, { part, id: unique.slice(i, i + 50).join(","), maxResults: 50 }),
    );
    out.push(...(data.items ?? []));
  }
  return out;
}

function analyticsReport(account: StoredAccount, params: Record<string, string | number>): Promise<YtAnalyticsReport> {
  return get<YtAnalyticsReport>(account, withQuery(ANALYTICS_URL, { ids: "channel==MINE", ...params }));
}

/* -------------------------------------------------------------- upload */

async function rawError(res: Response, fallback: string): Promise<PlatformApiError> {
  let message: string | null = null;
  try {
    message = apiErrorMessage(JSON.parse(await res.text()));
  } catch {
    message = null;
  }
  return new PlatformApiError("youtube", message ?? `${fallback} (${res.status})`, res.status, res.status === 401);
}

async function downloadVideo(item: MediaItem): Promise<{ bytes: Uint8Array<ArrayBuffer>; mime: string }> {
  if (!isAllowedMediaUrl(item.url)) {
    throw new PlatformApiError("youtube", "The video has to be uploaded through the app (Cloudinary) before it can go to YouTube.");
  }
  const tooLarge = () => new PlatformApiError("youtube", `The video is larger than ${MAX_VIDEO_MB} MB, the most this app sends to YouTube.`);
  if (item.bytes && item.bytes > MAX_VIDEO_BYTES) throw tooLarge();

  let res: Response;
  try {
    res = await fetch(item.url, { signal: AbortSignal.timeout(120_000), cache: "no-store" });
  } catch {
    throw new PlatformApiError("youtube", "The video couldn't be downloaded from Cloudinary.");
  }
  if (!res.ok) throw new PlatformApiError("youtube", `The video couldn't be downloaded from Cloudinary (${res.status}).`);
  const mime = videoMimeType(res.headers.get("content-type"), item.format);
  try {
    return { bytes: await readCapped(res, MAX_VIDEO_BYTES), mime };
  } catch (err) {
    if (err instanceof MediaTooLargeError) throw tooLarge();
    throw new PlatformApiError("youtube", "The video download from Cloudinary was interrupted.");
  }
}

/* ------------------------------------------------------------- adapter */

export const youtubeAdapter: PlatformAdapter = {
  platform: "youtube",
  scopes: [...YOUTUBE_SCOPES],
  usesPkce: true,

  isConfigured() {
    const c = config();
    return Boolean(c.googleClientId && c.googleClientSecret);
  },

  authorizeUrl({ state, redirectUri, codeChallenge, chooseAccount }: AuthorizeParams): string {
    const { clientId } = credentials();
    return withQuery(AUTHORIZE_URL, {
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: YOUTUBE_SCOPES.join(" "),
      access_type: "offline",
      // consent: always get a refresh token. select_account: let the owner pick another Google account or brand-account channel.
      prompt: chooseAccount ? "select_account consent" : "consent",
      include_granted_scopes: true,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: codeChallenge ? "S256" : undefined,
    });
  },

  async exchangeCode({ code, redirectUri, codeVerifier }: ExchangeParams): Promise<ConnectResult[]> {
    const { clientId, clientSecret } = credentials();
    const form: Record<string, string> = {
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    };
    if (codeVerifier) form.code_verifier = codeVerifier;
    const token = await requestJson<GoogleTokenResponse>("youtube", TOKEN_URL, { method: "POST", form });

    const scopes = parseScopes(token.scope, YOUTUBE_SCOPES);
    if (missingScopes(scopes, YOUTUBE_SCOPES).length > 0) {
      throw new PlatformApiError(
        "youtube",
        "Google didn't grant every permission the app needs (analytics, comments and uploads). Connect again and leave every box ticked.",
      );
    }
    if (!token.refresh_token) {
      throw new PlatformApiError(
        "youtube",
        "Google didn't return a refresh token. Remove the app at myaccount.google.com/permissions, then connect again.",
      );
    }

    const channel = await getMyChannel(token.access_token);
    if (!channel) {
      throw new PlatformApiError(
        "youtube",
        "This Google account has no YouTube channel. Create one on youtube.com, or connect again and pick the account or brand account that owns your channel.",
      );
    }

    const customUrl = channel.snippet?.customUrl;
    const extra: Record<string, string> = { channelId: channel.id };
    const uploads = channel.contentDetails?.relatedPlaylists?.uploads;
    if (uploads) extra.uploadsPlaylistId = uploads;

    return [
      {
        tokens: {
          accessToken: token.access_token,
          refreshToken: token.refresh_token,
          expiresAt: expiresAtFrom(token.expires_in),
          scopes,
        },
        profile: {
          externalId: channel.id,
          name: channel.snippet?.title ?? "YouTube channel",
          handle: customUrl ? (customUrl.startsWith("@") ? customUrl : `@${customUrl}`) : null,
          avatarUrl: pickThumbnail(channel.snippet?.thumbnails),
          extra,
        },
      },
    ];
  },

  async refreshTokens(account: StoredAccount): Promise<TokenSet | null> {
    if (!needsRefresh(account.tokenExpiresAt, new Date(), REFRESH_WINDOW_MS)) return null;
    if (!account.refreshToken) {
      throw new PlatformApiError("youtube", "The YouTube connection has no refresh token. Reconnect YouTube.", null, true);
    }
    const { clientId, clientSecret } = credentials();
    let token: GoogleTokenResponse;
    try {
      token = await requestJson<GoogleTokenResponse>("youtube", TOKEN_URL, {
        method: "POST",
        form: { client_id: clientId, client_secret: clientSecret, refresh_token: account.refreshToken, grant_type: "refresh_token" },
      });
    } catch (err) {
      // invalid_grant: revoked, expired (after 7 days while the OAuth app is in "Testing"), or the password changed.
      if (err instanceof PlatformApiError && (err.authError || err.status === 400)) {
        throw new PlatformApiError("youtube", `Google access for YouTube expired or was revoked (${err.message}).`, err.status, true);
      }
      throw err;
    }
    return {
      accessToken: token.access_token,
      // Google keeps the same refresh token; save a new one only if it sends one.
      ...(token.refresh_token ? { refreshToken: token.refresh_token } : {}),
      expiresAt: expiresAtFrom(token.expires_in),
      ...(token.scope ? { scopes: parseScopes(token.scope, YOUTUBE_SCOPES) } : {}),
    };
  },

  async fetchDailyMetrics(account: StoredAccount, since: DateKey, until: DateKey): Promise<DailyMetric[]> {
    const today = dateKey(new Date());
    const last = until < today ? until : today;
    if (since > last) return [];

    // The report runs to today so subscriber counts can be walked back from the current total.
    const [report, channel] = await Promise.all([
      analyticsReport(account, {
        startDate: since,
        endDate: today,
        metrics: "views,likes,comments,shares,subscribersGained,subscribersLost",
        dimensions: "day",
        sort: "day",
      }),
      getMyChannel(account.accessToken),
    ]);
    const uploads = await recentUploads(account, uploadsPlaylistOf(account, channel), `${since}T00:00:00Z`);

    return buildYoutubeDailyMetrics({
      accountId: account.id,
      rows: reportRows(report),
      currentSubscribers: subscriberCount(channel),
      uploadTimes: uploads.map((u) => u.publishedAt).filter((t): t is string => Boolean(t)),
      since,
      until: last,
      today,
    });
  },

  async fetchTopPosts(account: StoredAccount, limit: number): Promise<TopPost[]> {
    const max = Math.min(Math.max(Math.floor(limit) || 1, 1), 50);
    const today = dateKey(new Date());
    const report = await analyticsReport(account, {
      startDate: addDays(today, -(TOP_POSTS_WINDOW_DAYS - 1)),
      endDate: today,
      metrics: "views,likes,comments,shares",
      dimensions: "video",
      sort: "-views",
      maxResults: max,
    });
    const rows = reportRows(report);
    if (rows.length > 0) {
      const videos = await listVideos(account, rows.map((r) => String(r.video ?? "")), "snippet");
      const top = mapYoutubeTopPosts(account.id, rows, videos, max);
      if (top.length > 0) return top;
    }

    // New channels, or ones the Analytics API hasn't processed yet: rank the latest uploads by lifetime views.
    const uploads = await recentUploads(account, uploadsPlaylistOf(account, null), null, 1);
    if (uploads.length === 0) return [];
    return youtubeVideosToTopPosts(account.id, await listVideos(account, uploads.map((u) => u.videoId)), max);
  },

  async fetchInbox(account: StoredAccount): Promise<InboxItem[]> {
    const channelId = channelIdOf(account);
    const data = await get<YtList<YtCommentThread>>(
      account,
      withQuery(`${DATA_API}/commentThreads`, {
        part: "snippet,replies",
        allThreadsRelatedToChannelId: channelId,
        order: "time",
        maxResults: 50,
        textFormat: "plainText",
      }),
    );
    const threads = data.items ?? [];
    const videoIds = threads.map((t) => t.snippet?.videoId ?? t.snippet?.topLevelComment?.snippet?.videoId ?? "");
    const titles: Record<string, string> = {};
    for (const video of await listVideos(account, videoIds, "snippet")) {
      if (video.snippet?.title) titles[video.id] = video.snippet.title;
    }
    return mapYoutubeCommentThreads(account.id, threads, channelId, titles);
  },

  async reply(account: StoredAccount, item, text: string): Promise<void> {
    if (item.kind !== "comment") throw new PlatformApiError("youtube", "On YouTube you can only reply to comments.");
    const body = text.trim();
    if (!body) throw new PlatformApiError("youtube", "Write a reply first.");
    if ([...body].length > 10_000) throw new PlatformApiError("youtube", "YouTube replies can be at most 10,000 characters.");
    if (!/^[\w.-]{1,200}$/.test(item.replyTarget)) throw new PlatformApiError("youtube", "That comment can't be replied to.");

    await requestJson("youtube", withQuery(`${DATA_API}/comments`, { part: "snippet" }), {
      method: "POST",
      headers: bearer(account.accessToken),
      json: { snippet: { parentId: item.replyTarget, textOriginal: body } },
    });
  },

  async publish(account: StoredAccount, input: PublishInput): Promise<PublishOutput> {
    const videos = input.media.filter((m) => m.type === "video");
    if (input.media.length !== 1 || videos.length !== 1) {
      throw new PlatformApiError("youtube", "A YouTube post needs exactly one video and nothing else.");
    }
    const title = youtubeTitle(input.title, input.text);
    if (!title) throw new PlatformApiError("youtube", "Add a title for the YouTube video.");
    const description = cleanYoutubeText(input.text.trim());
    if (utf8Bytes(description) > YOUTUBE_DESCRIPTION_MAX_BYTES) {
      throw new PlatformApiError(
        "youtube",
        "The YouTube description is too long: the limit is 5,000 bytes, and emoji or non-Latin letters take more than one.",
      );
    }
    const privacyStatus = input.privacy ?? "public";

    const { bytes, mime } = await downloadVideo(videos[0]);

    // 1. Open a resumable upload session with the video's metadata.
    let start: Response;
    try {
      start = await fetch(withQuery(UPLOAD_URL, { uploadType: "resumable", part: "snippet,status" }), {
        method: "POST",
        headers: {
          ...bearer(account.accessToken),
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Length": String(bytes.byteLength),
          "X-Upload-Content-Type": mime,
        },
        body: JSON.stringify({ snippet: { title, description }, status: { privacyStatus } }),
        signal: AbortSignal.timeout(30_000),
        cache: "no-store",
      });
    } catch {
      throw new PlatformApiError("youtube", "YouTube couldn't be reached to start the upload.");
    }
    if (!start.ok) throw await rawError(start, "YouTube refused to start the upload");
    const session = start.headers.get("location");
    // The session URL gets the access token, so it must be Google's.
    if (!session || !/^https:\/\/([a-z0-9-]+\.)*googleapis\.com\//i.test(session)) {
      throw new PlatformApiError("youtube", "YouTube didn't return an upload address.");
    }

    // 2. Send the bytes in one request.
    let done: Response;
    try {
      done = await fetch(session, {
        method: "PUT",
        headers: { ...bearer(account.accessToken), "Content-Type": mime },
        body: bytes,
        signal: AbortSignal.timeout(280_000),
        cache: "no-store",
      });
    } catch {
      throw new PlatformApiError("youtube", "The upload to YouTube timed out or was interrupted.");
    }
    if (!done.ok) throw await rawError(done, "YouTube rejected the video");
    const video = (await done.json().catch(() => null)) as { id?: string } | null;
    if (!video?.id) throw new PlatformApiError("youtube", "YouTube took the upload but didn't return a video id.");

    return { externalId: video.id, url: youtubeWatchUrl(video.id) };
  },
};
