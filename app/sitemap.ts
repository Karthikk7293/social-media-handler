import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/env";

/** The landing page is the only public, indexable page; the app itself is private. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${appUrl()}/`, changeFrequency: "monthly", priority: 1 }];
}
