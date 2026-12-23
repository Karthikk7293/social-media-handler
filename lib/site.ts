import "server-only";
import { appUrl } from "./env";

/** What search engines and link previews say about the app. One place, so every surface stays in step. */
export const SITE_NAME = "Social Media Handler";
export const SITE_TITLE = "Social Media Handler: Scheduling, Analytics & Inbox";
export const SITE_DESCRIPTION =
  "Schedule posts, track analytics and reply to comments and DMs for Instagram, Facebook, YouTube and X from one dashboard, with a content calendar and reports.";
export const SITE_REPO = "https://github.com/Karthikk7293/social-media-handler";

/** The public origin (APP_URL, else the Vercel production domain), as a URL for metadataBase. */
export function siteUrl(): URL {
  return new URL(appUrl());
}
