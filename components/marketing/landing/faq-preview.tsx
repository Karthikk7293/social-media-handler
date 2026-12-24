import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HOME_FAQ } from "@/lib/faq";
import { FaqList } from "./faq-list";
import { SectionHeading } from "./section-heading";

/** A few common questions. FAQPage structured data lives on /faq, not here. */
export function FaqPreview() {
  return (
    <section aria-labelledby="faq-title" className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:py-24 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
        <div className="reveal">
          <SectionHeading
            id="faq-title"
            eyebrow="FAQ"
            title="Questions"
            lead="What it works with, what it costs to run, and what happens before you connect anything."
            align="left"
          />
          <Link href="/faq" className="mt-6 inline-flex items-center gap-1.5 font-medium text-accent-text hover:underline">
            All questions
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <FaqList items={HOME_FAQ} className="reveal bg-plane" />
      </div>
    </section>
  );
}
