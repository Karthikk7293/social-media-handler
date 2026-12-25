/**
 * JSON-LD for /pricing: the page, its place in the site, and the app with an
 * Offer per priced plan and billing period, in the currency Pro is billed in
 * (INR, through Razorpay). Prices in other currencies on the page are for
 * reference only, so they aren't offers. No ratings or reviews.
 * Pure (relative .ts imports only), so node:test can load it.
 */
import { BILLED_CURRENCY } from "../../../lib/billing-policy.ts";
import { PLANS, type Currency, type Plan } from "../../../lib/pricing.ts";

const IN_STOCK = "https://schema.org/InStock";

export interface OfferLd {
  "@type": "Offer";
  name: string;
  url: string;
  price: number;
  priceCurrency: Currency;
  availability: string;
  description: string;
  priceSpecification?: {
    "@type": "UnitPriceSpecification";
    price: number;
    priceCurrency: Currency;
    /** ISO 8601 duration of one billing period. */
    billingDuration: "P1M" | "P1Y";
    /** UN/CEFACT unit: MON (month) or ANN (year). */
    referenceQuantity: { "@type": "QuantitativeValue"; value: 1; unitCode: "MON" | "ANN" };
  };
}

/**
 * One Offer per priced plan and billing period, in the billed currency. A free
 * plan is one Offer at 0; Enterprise (custom price) has none. Free is open to
 * anyone, and Pro is sold through Razorpay, so both are available now.
 */
export function planOffers(base: string, plans: readonly Plan[] = PLANS, currency: Currency = BILLED_CURRENCY): OfferLd[] {
  const url = `${base}/pricing`;
  return plans.flatMap((plan): OfferLd[] => {
    const price = plan.price?.[currency];
    if (!price) return [];
    const common = {
      "@type": "Offer" as const,
      url,
      priceCurrency: currency,
      availability: IN_STOCK,
      description: plan.tagline,
    };
    if (price.monthly === 0 && price.yearly === 0) {
      return [{ ...common, name: plan.name, price: 0 }];
    }
    const yearTotal = price.yearly * 12;
    return [
      {
        ...common,
        name: `${plan.name}, billed monthly`,
        price: price.monthly,
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: price.monthly,
          priceCurrency: currency,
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
          priceCurrency: currency,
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
