import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { LEGAL_EFFECTIVE_DATE } from "@/lib/site";
import { cn } from "@/lib/utils";
import "./legal.css";

export interface LegalSection {
  /** Anchor id, e.g. "cookies". */
  id: string;
  title: string;
  body: ReactNode;
}

const LEGAL_DOCS = [
  { href: "/terms", label: "Terms of service" },
  { href: "/privacy", label: "Privacy policy" },
  { href: "/refunds", label: "Cancellation & refunds" },
  { href: "/data-deletion", label: "Data deletion" },
];

function TocList({ sections, className }: { sections: LegalSection[]; className?: string }) {
  return (
    <ol className={cn("flex flex-col gap-0.5 text-sm", className)}>
      {sections.map((s, i) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className="flex gap-2 rounded-md px-2.5 py-1.5 text-ink-2 hover:bg-surface-2 hover:text-ink">
            <span className="tabular w-5 shrink-0 text-ink-3">{i + 1}.</span>
            <span>{s.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}

/**
 * The shared layout of /terms, /privacy, /refunds and /data-deletion: title, effective
 * date, a table of contents with anchor links (a collapsible list on small
 * screens, a sticky column on wide ones) and numbered sections in readable
 * prose.
 */
export function LegalDocument({
  title,
  path,
  intro,
  sections,
}: {
  title: string;
  /** This page's path, left out of the "related" links. */
  path: string;
  intro: ReactNode;
  sections: LegalSection[];
}) {
  const related = LEGAL_DOCS.filter((d) => d.href !== path);

  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 pb-20 lg:pt-16">
      <header className="max-w-3xl">
        <p className="text-sm font-medium text-accent-text">Legal</p>
        <h1 className="mt-2 text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">{title}</h1>
        <p className="mt-4 text-sm text-ink-3">
          Effective {LEGAL_EFFECTIVE_DATE}
        </p>
        <div className="mt-6 text-lg leading-relaxed text-ink-2">{intro}</div>
      </header>

      <div className="mt-12 grid gap-10 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-16">
        <nav aria-labelledby="toc-title" className="no-print lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto">
          {/* Small screens: collapsed, so the document starts near the top. */}
          <details className="group rounded-xl border border-line bg-surface lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
              <span id="toc-title">On this page</span>
              <ChevronDown className="size-4 text-ink-3 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <TocList sections={sections} className="px-2 pb-3" />
          </details>
          <div className="hidden lg:block">
            <p aria-hidden className="px-2.5 text-xs font-semibold tracking-wide text-ink-3 uppercase">
              On this page
            </p>
            <TocList sections={sections} className="mt-2" />
          </div>
        </nav>

        <div className="min-w-0 max-w-3xl">
          <article className="legal-prose">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-24">
                <h2 id={`${s.id}-title`}>
                  <span className="legal-num">{i + 1}.</span>
                  {s.title}
                </h2>
                {s.body}
              </section>
            ))}
          </article>

          <aside aria-label="Related pages" className="no-print mt-16 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-6 text-sm">
            <span className="text-ink-3">Also read</span>
            {related.map((d) => (
              <Link key={d.href} href={d.href} className="font-medium text-accent-text underline-offset-2 hover:underline">
                {d.label}
              </Link>
            ))}
            <Link href="/faq" className="font-medium text-accent-text underline-offset-2 hover:underline">
              FAQ
            </Link>
            <Link href="/contact" className="font-medium text-accent-text underline-offset-2 hover:underline">
              Contact
            </Link>
          </aside>
        </div>
      </div>
    </div>
  );
}
