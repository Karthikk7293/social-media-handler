/**
 * The contract every platform integration implements. The rest of the app
 * (analytics sync, inbox, publishing, connect flow) only talks to platforms
 * through this interface, via getAdapter() and withAccount().
 */
import type { DailyMetric, DateKey, InboxItem, MediaItem, Platform, TopPost } from "../types";

/** A connected account with its tokens decrypted. Server-only; never send to the client. */
export interface StoredAccount {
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
  /** Code -> tokens -> the account/page/channel to manage. */
  exchangeCode(params: ExchangeParams): Promise<ConnectResult>;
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
