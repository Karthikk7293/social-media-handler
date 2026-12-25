import type { MetadataRoute } from "next";
import { appUrl } from "@/server/env";

/** The public pages. The app itself is private (noindex) and stays out. */
const PUBLIC_PAGES: { path: string; priority: number; changeFrequency: "weekly" | "monthly" | "yearly" }[] = [
  { path: "/", priority: 1, changeFrequency: "monthly" },
  { path: "/pricing", priority: 0.9, changeFrequency: "monthly" },
  { path: "/faq", priority: 0.7, changeFrequency: "monthly" },
  { path: "/terms", priority: 0.3, changeFrequency: "yearly" },
  { path: "/privacy", priority: 0.3, changeFrequency: "yearly" },
  { path: "/data-deletion", priority: 0.2, changeFrequency: "yearly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = appUrl();
  return PUBLIC_PAGES.map((p) => ({
    url: p.path === "/" ? `${base}/` : `${base}${p.path}`,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}
