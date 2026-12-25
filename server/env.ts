import "server-only";
import type { Platform } from "../lib/types";
import { parseKey } from "./security/crypto";

/**
 * Every setting the app reads from the environment, in one place.
 * Read lazily (functions, not constants) so builds work with no keys at all.
 * Nothing here is ever sent to the browser.
 */

function read(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

export function config() {
  return {
    authSecret: read("AUTH_SECRET"),
    googleClientId: read("GOOGLE_CLIENT_ID"),
    googleClientSecret: read("GOOGLE_CLIENT_SECRET"),
    allowedEmails: (read("ALLOWED_EMAILS") ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),

    mongoUri: read("MONGODB_URI"),
    mongoDb: read("MONGODB_DB") ?? "social_media_handler",
    tokenEncryptionKey: read("TOKEN_ENCRYPTION_KEY"),

    cloudinaryCloudName: read("CLOUDINARY_CLOUD_NAME"),
    cloudinaryApiKey: read("CLOUDINARY_API_KEY"),
    cloudinaryApiSecret: read("CLOUDINARY_API_SECRET"),
    cloudinaryFolder: read("CLOUDINARY_FOLDER") ?? "social-media-handler",

    qstashToken: read("QSTASH_TOKEN"),
    qstashUrl: read("QSTASH_URL"),
    qstashCurrentSigningKey: read("QSTASH_CURRENT_SIGNING_KEY"),
    qstashNextSigningKey: read("QSTASH_NEXT_SIGNING_KEY"),

    cronSecret: read("CRON_SECRET"),

    instagramAppId: read("INSTAGRAM_APP_ID"),
    instagramAppSecret: read("INSTAGRAM_APP_SECRET"),
    facebookAppId: read("FACEBOOK_APP_ID"),
    facebookAppSecret: read("FACEBOOK_APP_SECRET"),
    /** Meta Graph API version for Instagram and Facebook calls. */
    metaGraphVersion: read("META_GRAPH_VERSION") ?? "v26.0",

    xClientId: read("X_CLIENT_ID"),
    xClientSecret: read("X_CLIENT_SECRET"),
    /** Reading from the X API costs money per post read; off unless explicitly enabled. */
    xEnableReads: read("X_ENABLE_READS") === "true",
  };
}

function hasValidEncryptionKey(): boolean {
  const key = config().tokenEncryptionKey;
  if (!key) return false;
  try {
    parseKey(key);
    return true;
  } catch {
    return false;
  }
}

/** Which services are configured. These decide demo vs live everywhere. */
export const flags = {
  /** Google sign-in is set up: every app page requires login. */
  auth(): boolean {
    const c = config();
    return Boolean(c.authSecret && c.googleClientId && c.googleClientSecret && c.allowedEmails.length > 0);
  },
  /** Data is saved for real. Needs sign-in too, so nothing real is ever public. */
  storage(): boolean {
    return flags.auth() && Boolean(config().mongoUri) && hasValidEncryptionKey();
  },
  /** Uploads go to Cloudinary. */
  media(): boolean {
    const c = config();
    return flags.auth() && Boolean(c.cloudinaryCloudName && c.cloudinaryApiKey && c.cloudinaryApiSecret);
  },
  /** QStash publishes scheduled posts at the exact minute. */
  scheduler(): boolean {
    const c = config();
    return flags.storage() && Boolean(c.qstashToken && c.qstashCurrentSigningKey && c.qstashNextSigningKey);
  },
  /** The platform's developer app keys are present. */
  platformApp(platform: Platform): boolean {
    const c = config();
    switch (platform) {
      case "instagram":
        return Boolean(c.instagramAppId && c.instagramAppSecret);
      case "facebook":
        return Boolean(c.facebookAppId && c.facebookAppSecret);
      case "youtube":
        return Boolean(c.googleClientId && c.googleClientSecret);
      case "x":
        return Boolean(c.xClientId && c.xClientSecret);
    }
  },
  encryptionKeyPresentButInvalid(): boolean {
    return Boolean(config().tokenEncryptionKey) && !hasValidEncryptionKey();
  },
};

/** Env var names each piece needs, for the setup page and error messages. */
export const REQUIRED_ENV = {
  auth: ["AUTH_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "ALLOWED_EMAILS"],
  storage: ["MONGODB_URI", "TOKEN_ENCRYPTION_KEY"],
  media: ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"],
  scheduler: ["QSTASH_TOKEN", "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY"],
  cron: ["CRON_SECRET"],
  instagram: ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET"],
  facebook: ["FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET"],
  youtube: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  x: ["X_CLIENT_ID", "X_CLIENT_SECRET"],
} as const;

/** Which of the given env vars are set (names only; values never leave the server). */
export function envPresence(names: readonly string[]): { name: string; set: boolean }[] {
  return names.map((name) => ({ name, set: Boolean(read(name)) }));
}

/**
 * The public base URL, used for OAuth redirect URIs and QStash callbacks.
 * APP_URL wins; on Vercel the production domain is used; locally, localhost.
 */
export function appUrl(): string {
  const explicit = read("APP_URL");
  if (explicit) return explicit.replace(/\/$/, "");
  const vercelProd = read("VERCEL_PROJECT_PRODUCTION_URL");
  if (vercelProd) return `https://${vercelProd}`;
  return "http://localhost:3000";
}
