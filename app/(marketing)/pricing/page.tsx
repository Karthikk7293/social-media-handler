import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";
import { FaqList } from "@/components/marketing/landing/faq-list";
import { ContactLink } from "@/components/marketing/legal/contact";
import { OG_IMAGE } from "@/components/marketing/landing/og";
import { ComparisonTable } from "@/components/marketing/pricing/comparison-table";
import { PRICING_FAQ } from "@/components/marketing/pricing/pricing-faq";
import { PricingPlans } from "@/components/marketing/pricing/pricing-plans";
import { pricingJsonLd, serializeJsonLd } from "@/components/marketing/pricing/structured-data";
import { PAYMENT_METHODS, proBilledPrices } from "@/lib/billing-policy";
import { appUrl } from "@/server/env";
import { SITE_DESCRIPTION, SITE_NAME, SITE_REPO, legalInfo } from "@/lib/site";
import "../landing.css";

const TITLE = "Pricing";
const FULL_TITLE = `${TITLE} · ${SITE_NAME}`;
const DESCRIPTION =
  "Free, Pro and Enterprise plans for scheduling posts, analytics and a unified inbox across Instagram, Facebook, YouTube and X. Pro is billed in rupees through Razorpay; cancel any time.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/pricing" },
  // A page's openGraph and twitter replace the layout's (no deep merge), so every shared field is repeated,
  // including the share image, which the replacement would otherwise drop.
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_US",
    url: "/pricing",
    title: FULL_TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
  twitter: { card: "summary_large_image", title: FULL_TITLE, description: DESCRIPTION },
};

export default function PricingPage() {
  const jsonLd = pricingJsonLd({
    base: appUrl(),
    siteName: SITE_NAME,
    siteDescription: SITE_DESCRIPTION,
    title: FULL_TITLE,
    description: DESCRIPTION,
  });
  const contact = legalInfo();
  const pro = proBilledPrices();
  const linkClass = "font-medium text-accent-text hover:underline";

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />

      <section aria-labelledby="pricing-title" className="relative isolate overflow-hidden">
        <div aria-hidden className="lp-hero-glow absolute inset-0 -z-10" />
        <div className="mx-auto max-w-6xl px-5 pt-12 pb-20 lg:pt-16">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold text-accent-text">Pricing</p>
            <h1 id="pricing-title" className="mt-2 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              Start free. Upgrade when you post every day.
            </h1>
            <p className="mt-5 text-lg text-pretty text-ink-2">
              Every plan has analytics, the composer, the content calendar and the unified inbox. Pick the one that fits how
              many accounts you run.
            </p>
          </div>

          <p className="mx-auto mt-8 flex max-w-2xl items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-2">
            <Info className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden />
            <span>
              <span className="font-semibold text-ink">Pro is billed in Indian rupees through Razorpay.</span> Pay by card, UPI or
              net banking, and cancel any time on the Billing page: Pro stays on until the end of the period you&rsquo;ve paid
              for. Free needs no card. See the{" "}
              <Link href="/refunds" className={linkClass}>
                cancellation &amp; refund policy
              </Link>
              .
            </span>
          </p>

          <div className="mt-10">
            <h2 className="sr-only">Plans</h2>
            <PricingPlans />
          </div>

          <p className="mt-8 text-center text-sm text-ink-2">
            Dollar prices are for reference; Pro is charged in rupees. Whether a price includes tax such as GST is shown at
            checkout. Prefer to run it yourself?{" "}
            <a href={SITE_REPO} className={linkClass} rel="noopener">
              It&rsquo;s open source
            </a>
            .
          </p>
        </div>
      </section>

      <section aria-labelledby="compare-title" className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="mx-auto max-w-2xl text-center">
            <h2 id="compare-title" className="text-3xl font-semibold tracking-tight">
              Compare plans
            </h2>
            <p className="mt-3 text-ink-2">
              Everything in each plan. Rows marked <span className="font-medium text-ink">Soon</span> are planned and not
              built yet.
            </p>
          </div>
          <div className="mt-10">
            <ComparisonTable />
          </div>

          <div className="mt-12 rounded-2xl border border-line bg-surface p-6">
            <h3 className="font-semibold">Billing notes</h3>
            <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 text-sm text-ink-2 marker:text-ink-3 [&_a]:font-medium [&_a]:text-accent-text [&_a:hover]:underline">
              <li>
                Pro is billed in Indian rupees (INR) through Razorpay
                {pro ? (
                  <>
                    : {pro.monthly} a month, or {pro.yearlyTotal} a year ({pro.yearlyPerMonth} a month)
                  </>
                ) : null}
                . It&rsquo;s paid in advance and renews automatically until you cancel.
              </li>
              <li>US dollar prices are shown for reference only. You&rsquo;re charged the rupee price.</li>
              <li>You pay with {PAYMENT_METHODS} in Razorpay Checkout. Card and bank details go to Razorpay, not to this app.</li>
              <li>
                Cancel any time on the Billing page. Pro stays on until the end of the period you&rsquo;ve paid for, and nothing
                more is charged. Unused time isn&rsquo;t refunded; the{" "}
                <Link href="/refunds">Cancellation &amp; refund policy</Link> explains when a payment is refunded.
              </li>
              <li>Whether a price includes tax such as GST, and how much, is shown at checkout before you pay.</li>
              <li>Yearly prices are shown per month and billed once a year.</li>
              <li>Free stays free and needs no card.</li>
              <li>
                For Enterprise, <ContactLink info={contact} />.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="pricing-faq-title" className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
          <div>
            <h2 id="pricing-faq-title" className="text-3xl font-semibold tracking-tight">
              Billing questions
            </h2>
            <p className="mt-3 text-ink-2">Paying, cancelling, refunds and what each plan includes.</p>
            <Link href="/faq" className="mt-6 inline-flex items-center gap-1.5 font-medium text-accent-text hover:underline">
              All questions
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <FaqList items={PRICING_FAQ} className="bg-plane" />
        </div>
      </section>
    </>
  );
}
