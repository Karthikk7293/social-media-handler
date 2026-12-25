import "server-only";
import { appUrl } from "../server/env";

/** What search engines and link previews say about the app. One place, so every surface stays in step. */
export const SITE_NAME = "Social Media Handler";
export const SITE_TITLE = "Social Media Handler: Scheduling, Analytics & Inbox";
export const SITE_DESCRIPTION =
  "Schedule posts, track analytics and reply to comments and DMs for Instagram, Facebook, YouTube and X from one dashboard, with a content calendar and reports.";
export const SITE_REPO = "https://github.com/Karthikk7293/social-media-handler";

/** The public origin (https://social.karthiq.in unless APP_URL says otherwise), as a URL for metadataBase. */
export function siteUrl(): URL {
  return new URL(appUrl());
}

/** The bare host, e.g. social.karthiq.in: what people type into a search box. */
export function siteHost(): string {
  return siteUrl().hostname;
}

/**
 * Google Search Console's "HTML tag" verification code (the content="…" part), if the owner verifies
 * that way. Not needed when karthiq.in is verified as a Domain property: that covers every subdomain.
 */
export function googleSiteVerification(): string | undefined {
  return process.env.GOOGLE_SITE_VERIFICATION?.trim() || undefined;
}

/** When the public pages last changed meaningfully (the sitemap's lastmod). Bump it with real content changes. */
export const SITE_CONTENT_UPDATED = "2026-12-26";
/** The same date as LEGAL_EFFECTIVE_DATE, for the sitemap. */
export const LEGAL_UPDATED = "2026-12-26";

/** Shown on the legal pages. Set these in the environment before going public. */
export const LEGAL_EFFECTIVE_DATE = "December 26, 2026";

export interface LegalInfo {
  /** Who runs the service (a person or a company). */
  operator: string;
  /** Whose laws govern the terms. */
  jurisdiction: string;
  /** Where to reach the operator: an email address if set, otherwise the GitHub issues page. */
  contactEmail: string | null;
  contactHref: string;
  contactLabel: string;
  /** Optional, shown on /contact when set: the operator's postal address (LEGAL_ADDRESS). */
  address: string | null;
  /** Optional, shown on /contact when set: a support phone number (SUPPORT_PHONE). */
  phone: string | null;
}

export function legalInfo(): LegalInfo {
  const email = process.env.SUPPORT_EMAIL?.trim() || null;
  return {
    operator: process.env.LEGAL_NAME?.trim() || SITE_NAME,
    jurisdiction: process.env.LEGAL_JURISDICTION?.trim() || "India",
    contactEmail: email,
    contactHref: email ? `mailto:${email}` : `${SITE_REPO}/issues`,
    contactLabel: email ?? "the project's GitHub issues page",
    address: process.env.LEGAL_ADDRESS?.trim() || null,
    phone: process.env.SUPPORT_PHONE?.trim() || null,
  };
}
