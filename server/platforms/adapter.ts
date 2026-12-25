/**
 * The contract every platform integration implements. The rest of the app
 * (analytics sync, inbox, publishing, connect flow) only talks to platforms
 * through this interface, via getAdapter() and withAccount().
 */
import type { AccountId, DailyMetric, DateKey, InboxItem, MediaItem, Platform, PostFormat, TopPost } from "../../lib/types";
import type { WorkspaceScope } from "../db/scope";

/** A connected account with its tokens decrypted. Server-only; never send to the client. */
export interface StoredAccount {
  /** `${platform}:${externalId}`. Set `accountId` on every DailyMetric/TopPost/InboxItem you return to this. */
  id: AccountId;
  platform: Platform;
  externalId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  accessToken: string;
  refreshToken: string | null;
  tokenExpiresAt: Date | null;
  scopes: string[];
  /** Platform-specific ids saved at connect time, e.g. { pageId }, { igUserId }, { channelId }, { userId }. */
  extra: Record<string, string>;
  /** The workspace this copy of the account belongs to (to re-read or update it). */
  scope: WorkspaceScope;
}

export interface TokenSet {
  accessToken: string;
  /** Omit to keep the stored refresh token; null to clear it. */
  refreshToken?: string | null;
  expiresAt?: Date | null;
  scopes?: string[];
}

export interface ConnectedProfile {
  externalId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  extra?: Record<string, string>;
}

export interface ConnectResult {
  tokens: TokenSet;
  profile: ConnectedProfile;
}

export interface AuthorizeParams {
  state: string;
  redirectUri: string;
  /** S256 PKCE challenge, when the adapter uses PKCE. */
  codeChallenge?: string;
  /**
   * "Add another account": ask the platform to let the user pick or log into a
   * different account instead of silently reusing the current one (e.g.
   * Google prompt=select_account, Instagram force_reauth, Facebook
   * auth_type=rerequest so the Page picker shows again). Best effort per platform.
   */
  chooseAccount?: boolean;
}

export interface ExchangeParams {
  code: string;
  redirectUri: string;
  codeVerifier?: string;
}

export interface PublishInput {
  text: string;
  /** YouTube title. */
  title?: string;
  privacy?: "public" | "unlisted" | "private";
  media: MediaItem[];
  /**
   * How it goes out on this platform. Omitted or "post" is the platform's
   * regular post; adapters only get formats their platform offers
   * (lib/posts/formats.ts). Stories ignore `text`: they have no caption.
   */
  format?: PostFormat;
}

export interface PublishOutput {
  externalId: string;
  url: string | null;
}

export interface PlatformAdapter {
  platform: Platform;
  /** The developer app keys this adapter needs are present. */
  isConfigured(): boolean;
  /** OAuth scopes requested at connect time (shown on the setup page). */
  scopes: string[];
  usesPkce: boolean;

  /** URL to send the user to for consent. */
  authorizeUrl(params: AuthorizeParams): string;
  /**
   * Code -> tokens -> the account(s) to manage. Usually one; Facebook returns
   * one per Page the user granted (filtered by FACEBOOK_PAGE_ID if set).
   * Throw a clear error when there is nothing to manage (no channel, no Page).
   */
  exchangeCode(params: ExchangeParams): Promise<ConnectResult[]>;
  /**
   * Fresh tokens when the stored ones are expired or close to it, otherwise null.
   * Throw PlatformApiError with authError=true when the user must reconnect.
   */
  refreshTokens(account: StoredAccount): Promise<TokenSet | null>;

  /** One DailyMetric per day in [since, until] the platform has data for. */
  fetchDailyMetrics(account: StoredAccount, since: DateKey, until: DateKey): Promise<DailyMetric[]>;
  /** Best recent posts, highest engagement first. */
  fetchTopPosts(account: StoredAccount, limit: number): Promise<TopPost[]>;
  /** Recent comments, messages and mentions, newest first. `read` is filled in by the inbox service. */
  fetchInbox(account: StoredAccount): Promise<InboxItem[]>;
  reply(account: StoredAccount, item: Pick<InboxItem, "kind" | "replyTarget">, text: string): Promise<void>;
  publish(account: StoredAccount, input: PublishInput): Promise<PublishOutput>;
}

export class PlatformApiError extends Error {
  constructor(
    public readonly platform: Platform,
    message: string,
    public readonly status: number | null = null,
    /** The token is invalid or revoked: the account must be reconnected. */
    public readonly authError = false,
  ) {
    super(message);
    this.name = "PlatformApiError";
  }
}

export class NotImplementedError extends Error {
  constructor(platform: Platform, what: string) {
    super(`${what} is not available for ${platform} yet`);
    this.name = "NotImplementedError";
  }
}
