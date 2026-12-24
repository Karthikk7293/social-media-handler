import Link from "next/link";
import { ArrowRight, Mail } from "lucide-react";
import { FaqGroups } from "@/components/marketing/faq/faq-groups";
import { FaqSearch } from "@/components/marketing/faq/faq-search";
import { publicPageMetadata } from "@/components/marketing/legal/page-metadata";
import { buttonClass } from "@/components/ui/button";
import { FAQ_GROUPS } from "@/lib/faq";
import { legalInfo } from "@/lib/site";

export const metadata = publicPageMetadata({
  title: "Frequently asked questions",
  description:
    "How Social Media Handler connects to Instagram, Facebook Pages, YouTube and X, what you can post and schedule, how the inbox and analytics work, pricing, and how your data is kept safe.",
  path: "/faq",
});

/** FAQPage structured data with every question on the page. */
function faqJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_GROUPS.flatMap((group) =>
      group.items.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    ),
  };
}

export default function FaqPage() {
  const total = FAQ_GROUPS.reduce((n, g) => n + g.items.length, 0);
  const contact = legalInfo();

  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 pb-20 lg:pt-16">
      <script
        type="application/ld+json"
        // Escapes "<" so no string in the data can close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd()).replace(/</g, "\\u003c") }}
      />

      <header className="max-w-2xl">
        <p className="text-sm font-medium text-accent-text">FAQ</p>
        <h1 className="mt-2 text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">
          Frequently asked questions
        </h1>
        <p className="mt-5 text-lg text-ink-2">
          How it connects to Instagram, Facebook, YouTube and X, what you can post, what it costs, and how your data is
          handled.
        </p>
      </header>

      <div className="mt-12 grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14">
        <aside className="no-print flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
          <FaqSearch targetId="faq-list" total={total} />
          <nav aria-label="FAQ topics">
            <p className="text-sm font-medium text-ink">Topics</p>
            <ul className="mt-2 flex flex-wrap gap-2 lg:flex-col lg:gap-0.5">
              {FAQ_GROUPS.map((g) => (
                <li key={g.id}>
                  <a
                    href={`#${g.id}`}
                    className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm text-ink-2 hover:text-ink lg:w-full lg:justify-between lg:rounded-lg lg:border-transparent lg:bg-transparent lg:px-2.5 lg:py-1.5 lg:hover:bg-surface-2"
                  >
                    {g.title}
                    <span className="tabular hidden text-xs text-ink-3 lg:inline">{g.items.length}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <div id="faq-list" className="min-w-0">
          <FaqGroups groups={FAQ_GROUPS} />
        </div>
      </div>

      <section
        id="contact"
        aria-labelledby="contact-title"
        className="reveal mt-20 scroll-mt-24 rounded-2xl border border-line bg-surface p-8 sm:p-10"
      >
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <h2 id="contact-title" className="text-2xl font-semibold tracking-tight">
              Still have a question?
            </h2>
            <p className="mt-2 text-ink-2">
              {contact.contactEmail ? (
                <>
                  Email us at{" "}
                  <a href={contact.contactHref} className="font-medium text-accent-text underline-offset-2 hover:underline">
                    {contact.contactLabel}
                  </a>{" "}
                  and we&apos;ll get back to you.
                </>
              ) : (
                <>
                  Ask on{" "}
                  <a href={contact.contactHref} className="font-medium text-accent-text underline-offset-2 hover:underline">
                    {contact.contactLabel}
                  </a>{" "}
                  and we&apos;ll get back to you.
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href={contact.contactHref} className={buttonClass("primary", "md", "h-11 px-5")}>
              <Mail className="size-4" aria-hidden />
              {contact.contactEmail ? "Email us" : "Ask a question"}
            </a>
            <Link href="/pricing" className={buttonClass("secondary", "md", "h-11 px-5")}>
              See pricing
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
