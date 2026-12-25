import type { Metadata } from "next";
import { Suspense } from "react";
import { DeletedNotice } from "@/components/marketing/deleted-notice";
import { BuiltRight } from "@/components/marketing/landing/built-right";
import { FaqPreview } from "@/components/marketing/landing/faq-preview";
import { Features } from "@/components/marketing/landing/features";
import { FinalCta } from "@/components/marketing/landing/final-cta";
import { Hero } from "@/components/marketing/landing/hero";
import { HowItWorks } from "@/components/marketing/landing/how-it-works";
import { OG_IMAGE } from "@/components/marketing/landing/og";
import { PostFormats } from "@/components/marketing/landing/post-formats";
import { PricingTeaser } from "@/components/marketing/landing/pricing-teaser";
import { ProductTour } from "@/components/marketing/landing/product-tour";
import { appUrl } from "@/server/env";
import { SITE_DESCRIPTION, SITE_NAME, SITE_REPO, SITE_TITLE } from "@/lib/site";
import "./landing.css";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  // A page's openGraph and twitter replace the layout's (no deep merge), so repeat the shared fields.
  // That also drops the root opengraph-image file, so the image is listed again; twitter falls back to it.
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_US",
    url: "/",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE],
  },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
};

/** Structured data for the landing page: what the site is and what the app does. (FAQPage lives on /faq.) */
function jsonLd(base: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${base}/#website`,
        url: `${base}/`,
        name: SITE_NAME,
        // Lets Google match searches for the bare address (social.karthiq.in) to this site.
        alternateName: [new URL(base).hostname],
        description: SITE_DESCRIPTION,
        inLanguage: "en",
      },
      {
        "@type": "WebApplication",
        "@id": `${base}/#app`,
        name: SITE_NAME,
        url: `${base}/`,
        description: SITE_DESCRIPTION,
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Social media management",
        operatingSystem: "Any (web browser)",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        image: `${base}/opengraph-image`,
        featureList: [
          "Analytics for Instagram, Facebook, YouTube and X",
          "Post composer with per-platform text and previews",
          "Instagram and Facebook Stories, Instagram Reels and YouTube Shorts",
          "Scheduling on a content calendar",
          "Unified inbox for comments, messages and mentions",
          "Reports with CSV export",
          "Several accounts per platform",
        ],
        sameAs: [SITE_REPO],
      },
    ],
  };
}

/** /demo is the interactive demo: a clickable walkthrough with a demo shop's sample data. Nothing is saved or posted. */
const TRY_THE_DEMO = { href: "/demo", label: "Try the demo" };

export default function HomePage() {

  return (
    <>
      <script
        type="application/ld+json"
        // Escapes "<" so no string in the data can close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(appUrl())).replace(/</g, "\\u003c") }}
      />
      {/* Reads ?deleted=1 in the browser, so this page stays static. */}
      <Suspense fallback={null}>
        <DeletedNotice />
      </Suspense>
      <Hero secondary={TRY_THE_DEMO} />
      <ProductTour />
      <HowItWorks />
      <Features />
      <PostFormats />
      <BuiltRight repoUrl={SITE_REPO} />
      <PricingTeaser />
      <FaqPreview />
      <FinalCta secondary={TRY_THE_DEMO} />
    </>
  );
}
