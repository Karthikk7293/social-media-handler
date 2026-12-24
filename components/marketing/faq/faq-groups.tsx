import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { faqItemId, type FaqGroup } from "@/lib/faq";
import { cn } from "@/lib/utils";

/**
 * Every FAQ group as native <details> accordions: server-rendered, readable
 * without JavaScript, and keyboard accessible (each <summary> is a button).
 * <FaqSearch> filters these through the data attributes.
 */
export function FaqGroups({ groups }: { groups: FaqGroup[] }) {
  return (
    <div className="flex flex-col gap-12">
      {groups.map((group, index) => (
        <section
          key={group.id}
          id={group.id}
          aria-labelledby={`${group.id}-title`}
          data-faq-group=""
          // The first two groups can be on screen at load, so only the later ones fade in.
          className={cn("scroll-mt-24", index > 1 && "reveal")}
        >
          <h2 id={`${group.id}-title`} className="text-xl font-semibold tracking-tight">
            {group.title}
          </h2>
          <div className="mt-4 flex flex-col gap-2">
            {group.items.map((item) => (
              <details
                key={item.q}
                id={faqItemId(group.id, item.q)}
                data-faq-item=""
                className="group scroll-mt-24 rounded-xl border border-line bg-surface transition-colors open:border-line-strong hover:border-line-strong"
              >
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 rounded-xl px-5 py-4 font-medium text-ink [&::-webkit-details-marker]:hidden">
                  <span>{item.q}</span>
                  <span
                    aria-hidden
                    className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-2 transition-transform duration-200 group-open:rotate-180 group-open:bg-accent-soft group-open:text-accent-text"
                  >
                    <ChevronDown className="size-4" />
                  </span>
                </summary>
                <div className="px-5 pb-5 text-ink-2">
                  <p className="max-w-prose leading-relaxed">{item.a}</p>
                  {item.more ? (
                    <Link
                      href={item.more.href}
                      className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent-text underline-offset-2 hover:underline"
                    >
                      {item.more.label}
                      <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  ) : null}
                </div>
              </details>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
