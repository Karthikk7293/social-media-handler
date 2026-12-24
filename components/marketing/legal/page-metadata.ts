import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { OG_IMAGE } from "@/components/marketing/landing/og";

/**
 * Metadata for a public page: title, description, canonical URL and link
 * previews. A page's openGraph and twitter replace the root layout's (no deep
 * merge), so the shared fields are repeated here. The share image still comes
 * from app/opengraph-image.tsx.
 */
export function publicPageMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  const fullTitle = `${title} · ${SITE_NAME}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", url: path, title: fullTitle, description, images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title: fullTitle, description },
  };
}
