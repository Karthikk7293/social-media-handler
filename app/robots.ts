import type { MetadataRoute } from "next";

/** Only the landing page is meant for search engines; the app itself is private. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/$",
      disallow: ["/api/", "/dashboard", "/analytics", "/reports", "/compose", "/calendar", "/posts", "/inbox", "/accounts", "/settings", "/login"],
    },
  };
}
