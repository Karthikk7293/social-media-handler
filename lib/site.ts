import "server-only";
import { appUrl } from "../server/env";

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

/** Shown on the legal pages. Set these in the environment before going public. */
export const LEGAL_EFFECTIVE_DATE = "December 23, 2026";

export interface LegalInfo {
  /** Who runs the service (a person or a company). */
  operator: string;
  /** Whose laws govern the terms. */
  jurisdiction: string;
  /** Where to reach the operator: an email address if set, otherwise the GitHub issues page. */
  contactEmail: string | null;
  contactHref: string;
  contactLabel: string;
}

export function legalInfo(): LegalInfo {
  const email = process.env.SUPPORT_EMAIL?.trim() || null;
  return {
    operator: process.env.LEGAL_NAME?.trim() || SITE_NAME,
    jurisdiction: process.env.LEGAL_JURISDICTION?.trim() || "India",
    contactEmail: email,
    contactHref: email ? `mailto:${email}` : `${SITE_REPO}/issues`,
    contactLabel: email ?? "the project's GitHub issues page",
  };
}
