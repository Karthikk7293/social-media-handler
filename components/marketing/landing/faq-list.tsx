import { ChevronDown } from "lucide-react";
import type { FaqItem } from "@/lib/faq";
import { cn } from "@/lib/utils";

/**
 * Questions as native disclosure widgets: keyboard and screen-reader support
 * for free, and the answers stay in the HTML for search engines. landing.css
 * animates the opening where the browser supports it.
 */
export function FaqList({ items, className }: { items: FaqItem[]; className?: string }) {
  return (
    <div className={cn("divide-y divide-line rounded-2xl border border-line bg-surface", className)}>
      {items.map(({ q, a }) => (
        <details key={q} className="lp-faq group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium [&::-webkit-details-marker]:hidden">
            <h3 className="text-[15px]">{q}</h3>
            <ChevronDown className="size-4 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-180" aria-hidden />
          </summary>
          <p className="px-5 pb-5 text-ink-2">{a}</p>
        </details>
      ))}
    </div>
  );
}
