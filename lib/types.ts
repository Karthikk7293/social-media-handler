/**
 * Shared domain types. Every slice of the app (analytics, publishing, inbox,
 * accounts) speaks in these shapes, whether the data is live or demo.
 * Pure types only: safe to import from client components and tests.
 */

export type Platform = "instagram" | "facebook" | "youtube" | "x";

/**
 * A connected account's id: `${platform}:${externalId}` (externalId is the
 * platform's own user/page/channel id). Several accounts per platform are allowed.
 */
export type AccountId = string;

/** A YYYY-MM-DD day in UTC. */
export type DateKey = string;

/** One account's numbers for one day. Null means "this platform doesn't report it". */
export interface DailyMetric {
  platform: Platform;
  accountId: AccountId;
  date: DateKey;
  /** Follower / subscriber count at the end of the day. */
  followers: number | null;
  /** Views / impressions of content that day. */
  views: number;
  /** Unique accounts reached, where the platform reports it. */
  reach: number | null;
  /** Likes + comments + shares + saves (the platform's own interaction total). */
  engagements: number;
  likes: number;
  comments: number;
  shares: number;
  /** Posts published that day. */
  postsPublished: number;
}

export interface TopPost {
  id: string;
  platform: Platform;
  accountId: AccountId;
  text: string;
  url: string | null;
  thumbnailUrl: string | null;
  publishedAt: string; // ISO
  views: number | null;
  likes: number;
  comments: number;
  shares: number | null;
}

export type InboxKind = "comment" | "message" | "mention";

export interface InboxReply {
  authorName: string;
  text: string;
  createdAt: string; // ISO
  fromUs: boolean;
}

export interface InboxItem {
  /** `${platform}:${externalId}`, stable across fetches. */
  id: string;
  platform: Platform;
  /** The connected account this item belongs to; replies go out from it. */
  accountId: AccountId;
  kind: InboxKind;
  authorName: string;
  authorHandle: string | null;
  authorAvatarUrl: string | null;
  text: string;
  createdAt: string; // ISO
  /** What the comment is on (post caption / video title), if any. */
  contextTitle: string | null;
  contextUrl: string | null;
  /** Platform-specific id the reply goes to (comment id, conversation/recipient id, tweet id). */
  replyTarget: string;
  read: boolean;
  replies: InboxReply[];
}

export type PostStatus = "draft" | "scheduled" | "publishing" | "published" | "partial" | "failed";

export interface MediaItem {
  url: string;
  publicId: string | null;
  type: "image" | "video";
  width: number | null;
  height: number | null;
  bytes: number | null;
  durationSec: number | null;
  format: string | null;
}

/**
 * How a post goes out on one platform. "post" is each platform's default
 * (an Instagram feed post, a Facebook Page post, a YouTube video, a post on X);
 * the others exist only where the platform has them (see lib/posts/formats.ts).
 */
export type PostFormat = "post" | "reel" | "story" | "short";

/** Per-platform overrides of the shared post text. */
export interface PlatformContent {
  text?: string;
  /** YouTube title. */
  title?: string;
  /** YouTube privacy. */
  privacy?: "public" | "unlisted" | "private";
  /** Missing means "post" (posts saved before formats existed have none). */
  format?: PostFormat;
}

export interface PlatformResult {
  platform: Platform;
  /** Account name at publish time, for display after an account is removed. */
  accountName: string;
  status: "published" | "failed" | "skipped";
  externalId?: string;
  url?: string;
  error?: string;
  at: string; // ISO
}

export interface Post {
  id: string;
  status: PostStatus;
  /** Shared text used by every platform unless overridden. */
  text: string;
  /** The accounts the post goes to (one or more per platform). */
  accountIds: AccountId[];
  /** Platforms of those accounts; drives validation and per-platform overrides. */
  platforms: Platform[];
  overrides: Partial<Record<Platform, PlatformContent>>;
  media: MediaItem[];
  scheduledAt: string | null; // ISO
  publishedAt: string | null; // ISO
  /** Outcome per target account, keyed by AccountId. */
  results: Record<AccountId, PlatformResult>;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

/** A connected account as the UI may see it (never includes tokens). */
export interface ConnectedAccountView {
  id: AccountId;
  platform: Platform;
  externalId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  connectedAt: string; // ISO
  lastSyncedAt: string | null; // ISO
  status: "active" | "error";
  lastError: string | null;
}

/**
 * Where a platform's data comes from right now.
 * - demo: the workspace isn't live yet (no sign-in/database/encryption keys)
 * - needs-app-keys: workspace is live, but this platform's developer app keys are missing
 * - not-connected: keys are there, no account has been connected
 * - connected: at least one real account is connected
 */
export type PlatformState = "demo" | "needs-app-keys" | "not-connected" | "connected";

export interface PlatformMode {
  platform: Platform;
  state: PlatformState;
  /** Analytics and inbox show real data. (X also needs paid reads switched on.) */
  liveData: boolean;
  /** Posts really go out to this platform. */
  livePublishing: boolean;
  /** Plain-language reason shown next to a Demo badge. */
  reason: string;
  /** Real connected accounts (empty unless state is "connected"). */
  accounts: ConnectedAccountView[];
  /**
   * The accounts the UI shows and works with for this platform: the real
   * ones when liveData, otherwise the demo ones. Use this for account pickers.
   */
  displayAccounts: ConnectedAccountView[];
}

export interface WorkspaceMode {
  /** Google sign-in is configured, so the app requires login. */
  auth: boolean;
  /** Sign-in + MongoDB + token encryption are configured: data is saved for real. */
  storage: boolean;
  /** Cloudinary is configured: uploads are stored. */
  media: boolean;
  /** QStash is configured: scheduled posts go out at the exact time. */
  scheduler: boolean;
  platforms: Record<Platform, PlatformMode>;
  /** Every real connected account, across platforms. */
  accounts: ConnectedAccountView[];
}

/** Result shape returned by every server action. */
export type ActionResult<T = undefined> =
  | { ok: true; demo: boolean; data?: T; message?: string }
  | { ok: false; error: string };
