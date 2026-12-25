import type { MetadataRoute } from "next";
import { appUrl } from "@/server/env";

/**
 * Crawlers may fetch every page so they can see each one's robots meta tag:
 * the landing page is indexable, the app and sign-in pages say noindex.
 * Only the API is off limits.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
