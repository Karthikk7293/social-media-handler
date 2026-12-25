import type { MetadataRoute } from "next";
import { LEGAL_UPDATED, SITE_CONTENT_UPDATED } from "@/lib/site";
import { appUrl } from "@/server/env";

/** The public pages. The app itself is private (noindex) and stays out. */
const PUBLIC_PAGES: {
  path: string;
  priority: number;
  changeFrequency: "weekly" | "monthly" | "yearly";
  updated: string;
}[] = [
  { path: "/", priority: 1, changeFrequency: "monthly", updated: SITE_CONTENT_UPDATED },
  { path: "/pricing", priority: 0.9, changeFrequency: "monthly", updated: SITE_CONTENT_UPDATED },
  { path: "/demo", priority: 0.8, changeFrequency: "monthly", updated: SITE_CONTENT_UPDATED },
  { path: "/faq", priority: 0.7, changeFrequency: "monthly", updated: SITE_CONTENT_UPDATED },
  { path: "/about", priority: 0.5, changeFrequency: "yearly", updated: SITE_CONTENT_UPDATED },
  { path: "/contact", priority: 0.5, changeFrequency: "yearly", updated: SITE_CONTENT_UPDATED },
  { path: "/terms", priority: 0.3, changeFrequency: "yearly", updated: LEGAL_UPDATED },
  { path: "/privacy", priority: 0.3, changeFrequency: "yearly", updated: LEGAL_UPDATED },
  { path: "/refunds", priority: 0.3, changeFrequency: "yearly", updated: LEGAL_UPDATED },
  { path: "/data-deletion", priority: 0.2, changeFrequency: "yearly", updated: LEGAL_UPDATED },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = appUrl();
  return PUBLIC_PAGES.map((p) => ({
    url: p.path === "/" ? `${base}/` : `${base}${p.path}`,
    lastModified: p.updated,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}
