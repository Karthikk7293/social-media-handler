import type { AccountId, MediaItem, Platform, PlatformState, Post } from "@/lib/types";

/** An account the composer can post to (no tokens, just what the picker shows). */
export interface ComposerAccount {
  id: AccountId;
  platform: Platform;
  name: string;
  handle: string | null;
  /** "error" when the account needs reconnecting. */
  status: "active" | "error";
}

export interface ComposerPlatform {
  platform: Platform;
  state: PlatformState;
  /** Posts really go out (a live workspace with a connected account). */
  livePublishing: boolean;
  /** Why it's demo, for the badge. */
  reason: string;
  accounts: ComposerAccount[];
}

export interface ComposerWorkspace {
  /** Nothing is saved (demo workspace). */
  demo: boolean;
  /**
   * A signed-out visitor trying the demo of a live app: the copy invites
   * them to sign in, instead of telling them to add keys.
   */
  visitor: boolean;
  /** Uploads go to Cloudinary (live workspace with Cloudinary keys). */
  uploads: boolean;
  /** QStash is set up: scheduled posts go out at the exact minute. */
  scheduler: boolean;
  /** The viewer can open the Setup page (admins, or anyone before the app is configured). */
  canSetup: boolean;
}

/** What the composer starts from. `id` is null for a new post (or a copy of a published one). */
export interface ComposerInitial {
  id: string | null;
  status: Post["status"] | null;
  text: string;
  accountIds: AccountId[];
  overrides: Post["overrides"];
  media: MediaItem[];
  scheduledAt: string | null;
  /** YYYY-MM-DD from ?date=, pre-fills the schedule day (local). */
  date: string | null;
}

/** One media item in the composer, while uploading or once ready. */
export interface ComposerMedia {
  key: string;
  name: string;
  type: "image" | "video";
  /** What the preview shows: an object URL while local/uploading, then the stored URL. */
  previewUrl: string;
  state: "uploading" | "ready" | "local" | "error";
  /** 0-100 while uploading. */
  progress: number;
  error: string | null;
  /** Set once the item can be saved with the post (ready, or local in demo). */
  item: MediaItem | null;
}
