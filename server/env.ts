import "server-only";
import { publicOrigin } from "../lib/domain";
import type { Platform } from "../lib/types";
import { emailList, isLiveConfigured, strongAuthSecret, validEmailFrom, validEncryptionKey } from "./auth/requirements";
import { paymentsReady, razorpayMode, type PlanIds, type RazorpayMode } from "./billing/config";
import type { ResendConfig } from "./email/resend";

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
    /** Admins: they also see Setup. Sign-up is open to anyone with a Google account. */
    adminEmails: emailList(read("ADMIN_EMAILS")),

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

    /** Resend: account emails (confirm your email, reset your password). Server only. */
    resendApiKey: read("RESEND_API_KEY"),
    /** The sender, e.g. `Social Media Handler <noreply@your-domain>`, on a domain verified in Resend. */
    emailFrom: read("EMAIL_FROM"),
    /** Shown on the legal pages; account emails use it as the reply-to address. */
    supportEmail: read("SUPPORT_EMAIL"),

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

    /** Razorpay: the key id is public (Checkout gets it); the two secrets never leave the server. */
    razorpayKeyId: read("RAZORPAY_KEY_ID"),
    razorpayKeySecret: read("RAZORPAY_KEY_SECRET"),
    razorpayWebhookSecret: read("RAZORPAY_WEBHOOK_SECRET"),
    /** Plan ids from the Razorpay dashboard. Only the billing periods with a plan are offered. */
    razorpayPlans: {
      monthly: read("RAZORPAY_PLAN_PRO_MONTHLY"),
      yearly: read("RAZORPAY_PLAN_PRO_YEARLY"),
    } satisfies PlanIds,
  };
}

/** Test or live Razorpay keys (from the key id's prefix), or null if no valid key id is set. */
export function razorpayKeyMode(): RazorpayMode | null {
  return razorpayMode(config().razorpayKeyId);
}

function hasValidEncryptionKey(): boolean {
  return validEncryptionKey(config().tokenEncryptionKey);
}

/** Which services are configured. These decide demo vs live everywhere. */
export const flags = {
  /**
   * The app is live: Google sign-in, MongoDB and the token encryption key are
   * all set, so people sign in and each gets a private workspace. Otherwise
   * the whole app is the open demo. Same check as proxy.ts.
   */
  live(): boolean {
    return isLiveConfigured(process.env);
  },
  /** Sign-in is on (same as live: workspaces need the database). */
  auth(): boolean {
    return flags.live();
  },
  /**
   * The app can save data. This says nothing about the current visitor: a
   * demo visitor still gets sample data. Request code asks the viewer
   * (server/auth/viewer.ts); only background jobs use this.
   */
  storage(): boolean {
    return flags.live();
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
  /**
   * Pro can be bought: the app is live and the Razorpay key id, key secret,
   * webhook secret and at least one plan id are set. Otherwise the Billing
   * page is a Demo with Upgrade switched off.
   */
  payments(): boolean {
    const c = config();
    return paymentsReady({
      live: flags.live(),
      keyId: c.razorpayKeyId,
      keySecret: c.razorpayKeySecret,
      webhookSecret: c.razorpayWebhookSecret,
      plans: c.razorpayPlans,
    });
  },
  /**
   * Account emails can go out: the app is live and RESEND_API_KEY and a
   * valid EMAIL_FROM are set. Email-and-password sign-up and "forgot
   * password" need it; until then they're shown switched off. Google
   * sign-in and password sign-in for existing accounts don't.
   */
  email(): boolean {
    const c = config();
    return flags.live() && Boolean(c.resendApiKey) && validEmailFrom(c.emailFrom);
  },
  emailFromPresentButInvalid(): boolean {
    const from = config().emailFrom;
    return Boolean(from) && !validEmailFrom(from);
  },
  encryptionKeyPresentButInvalid(): boolean {
    return Boolean(config().tokenEncryptionKey) && !hasValidEncryptionKey();
  },
  authSecretPresentButWeak(): boolean {
    const secret = config().authSecret;
    return Boolean(secret) && !strongAuthSecret(secret);
  },
};

/** Env var names each piece needs, for the setup page and error messages. */
export const REQUIRED_ENV = {
  /** Sign-in and workspaces: all six are needed before anything is live. */
  auth: ["AUTH_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "ADMIN_EMAILS", "MONGODB_URI", "TOKEN_ENCRYPTION_KEY"],
  storage: ["MONGODB_URI", "TOKEN_ENCRYPTION_KEY"],
  media: ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"],
  scheduler: ["QSTASH_TOKEN", "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY"],
  cron: ["CRON_SECRET"],
  /** Resend: both, for email-and-password sign-up and password reset emails. */
  email: ["RESEND_API_KEY", "EMAIL_FROM"],
  instagram: ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET"],
  facebook: ["FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET"],
  youtube: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  x: ["X_CLIENT_ID", "X_CLIENT_SECRET"],
  /** Razorpay: all three, plus at least one of the plan ids below. */
  payments: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"],
  paymentPlans: ["RAZORPAY_PLAN_PRO_MONTHLY", "RAZORPAY_PLAN_PRO_YEARLY"],
} as const;

/** What sendEmail() needs, or null while account emails are off (flags.email()). */
export function emailSettings(): ResendConfig | null {
  if (!flags.email()) return null;
  const c = config();
  return { apiKey: c.resendApiKey as string, from: c.emailFrom as string, replyTo: c.supportEmail ?? null };
}

/** Which of the given env vars are set (names only; values never leave the server). */
export function envPresence(names: readonly string[]): { name: string; set: boolean }[] {
  return names.map((name) => ({ name, set: Boolean(read(name)) }));
}

/**
 * The public base URL (https://social.karthiq.in in production): canonical
 * links, sitemap, OAuth redirect URIs and QStash callbacks. APP_URL
 * overrides it. See lib/domain.ts.
 */
export function appUrl(): string {
  return publicOrigin(process.env);
}
