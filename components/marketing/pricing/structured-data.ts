/**
 * JSON-LD for /pricing: the page, its place in the site, and the app with an
 * Offer per priced plan and billing period (USD). No ratings or reviews.
 * Pure (relative .ts imports only), so node:test can load it.
 */
import { PLANS, type Plan } from "../../../lib/pricing.ts";

const PRE_ORDER = "https://schema.org/PreOrder";

export interface OfferLd {
  "@type": "Offer";
  name: string;
  url: string;
  price: number;
  priceCurrency: "USD";
  availability: string;
  description: string;
  priceSpecification?: {
    "@type": "UnitPriceSpecification";
    price: number;
    priceCurrency: "USD";
    /** ISO 8601 duration of one billing period. */
    billingDuration: "P1M" | "P1Y";
    /** UN/CEFACT unit: MON (month) or ANN (year). */
    referenceQuantity: { "@type": "QuantitativeValue"; value: 1; unitCode: "MON" | "ANN" };
  };
}

/**
 * One Offer per priced plan and billing period. A free plan is one Offer at 0;
 * Enterprise (custom price) has none. Billing isn't live, so every Offer is a
 * pre-order: choosing a plan signs you up on Free, and nothing is charged.
 */
export function planOffers(base: string, plans: readonly Plan[] = PLANS): OfferLd[] {
  const url = `${base}/pricing`;
  return plans.flatMap((plan): OfferLd[] => {
    const usd = plan.price?.USD;
    if (!usd) return [];
    const common = {
      "@type": "Offer" as const,
      url,
      priceCurrency: "USD" as const,
      availability: PRE_ORDER,
      description: plan.tagline,
    };
    if (usd.monthly === 0 && usd.yearly === 0) {
      return [{ ...common, name: plan.name, price: 0 }];
    }
    const yearTotal = usd.yearly * 12;
    return [
      {
        ...common,
        name: `${plan.name}, billed monthly`,
        price: usd.monthly,
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: usd.monthly,
          priceCurrency: "USD",
          billingDuration: "P1M",
          referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "MON" },
        },
      },
      {
        ...common,
        name: `${plan.name}, billed yearly`,
        price: yearTotal,
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: yearTotal,
          priceCurrency: "USD",
          billingDuration: "P1Y",
          referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "ANN" },
        },
      },
    ];
  });
}

export interface PricingPageInfo {
  base: string;
  siteName: string;
  siteDescription: string;
  title: string;
  description: string;
}

export function pricingJsonLd({ base, siteName, siteDescription, title, description }: PricingPageInfo) {
  const pageUrl = `${base}/pricing`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: title,
        description,
        inLanguage: "en",
        isPartOf: { "@id": `${base}/#website` },
        about: { "@id": `${base}/#app` },
        breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${base}/` },
          { "@type": "ListItem", position: 2, name: "Pricing", item: pageUrl },
        ],
      },
      {
        "@type": "WebApplication",
        "@id": `${base}/#app`,
        name: siteName,
        url: `${base}/`,
        description: siteDescription,
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Social media management",
        operatingSystem: "Any (web browser)",
        offers: planOffers(base),
      },
    ],
  };
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so no string can close the tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
