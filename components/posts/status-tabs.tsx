import Link from "next/link";
import { cn } from "@/lib/utils";
import { POST_FILTERS, type PostFilter } from "./filters";

/** The status filter row on the Posts page. Links, so each tab has its own URL. */
export function StatusTabs({ active, counts }: { active: PostFilter; counts: Record<PostFilter, number> }) {
  return (
    <nav aria-label="Filter posts by status" className="-mx-4 mb-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {POST_FILTERS.map((filter) => {
          const current = filter.id === active;
          return (
            <li key={filter.id}>
              <Link
                href={filter.id === "all" ? "/posts" : `/posts?status=${filter.id}`}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex items-center gap-2 rounded-t-lg border-b-2 px-3 py-2.5 text-sm transition-colors",
                  current ? "border-accent font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink",
                )}
              >
                {filter.label}
                <span
                  aria-hidden
                  className={cn(
                    "tabular rounded-full px-1.5 py-0.5 text-[11px] leading-none font-medium",
                    current ? "bg-accent-soft text-accent-text" : "bg-surface-2 text-ink-2",
                  )}
                >
                  {counts[filter.id]}
                </span>
                <span className="sr-only">
                  , {counts[filter.id]} {counts[filter.id] === 1 ? "post" : "posts"}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
