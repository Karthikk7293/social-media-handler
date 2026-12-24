"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search, X } from "lucide-react";

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Filters the server-rendered FAQ (<FaqGroups>) in place. The questions stay
 * in the HTML for search engines and no-JS readers; this only toggles
 * `hidden` on the items and groups inside `#targetId`, and opens matching
 * answers while a search is active.
 *
 * Also opens the question named in the URL hash, so /faq#<question-id>
 * links land on an open answer.
 */
export function FaqSearch({ targetId, total }: { targetId: string; total: number }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(total);
  /** Answers this search opened, so clearing it closes them again. */
  const openedBySearch = useRef(new Set<HTMLDetailsElement>());
  const inputId = useId();

  useEffect(() => {
    const openFromHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const el = document.getElementById(id);
      if (el instanceof HTMLDetailsElement) el.open = true;
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, []);

  function apply(value: string) {
    setQuery(value);
    const root = document.getElementById(targetId);
    if (!root) return;

    const words = normalize(value).split(" ").filter(Boolean);
    const searching = words.length > 0;
    let count = 0;

    root.querySelectorAll<HTMLElement>("[data-faq-group]").forEach((group) => {
      let inGroup = 0;
      group.querySelectorAll<HTMLDetailsElement>("details[data-faq-item]").forEach((item) => {
        const text = normalize(item.textContent ?? "");
        const match = !searching || words.every((w) => text.includes(w));
        item.hidden = !match;
        if (match) inGroup += 1;

        if (searching && match && !item.open && value.trim().length >= 2) {
          item.open = true;
          openedBySearch.current.add(item);
        } else if ((!searching || !match) && openedBySearch.current.has(item)) {
          item.open = false;
          openedBySearch.current.delete(item);
        }
      });
      group.hidden = inGroup === 0;
      count += inGroup;
    });
    setShown(count);
  }

  const searching = query.trim() !== "";

  return (
    <div>
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        Search the questions
      </label>
      <div className="relative mt-1.5">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => apply(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query) {
              e.preventDefault();
              apply("");
            }
          }}
          placeholder="Stories, scheduling, cookies…"
          autoComplete="off"
          className="h-10 w-full rounded-lg border border-line bg-surface pr-9 pl-9 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {searching ? (
          <button
            type="button"
            onClick={() => apply("")}
            aria-label="Clear the search"
            className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
      <p aria-live="polite" className="mt-2 text-xs text-ink-3">
        {searching ? `${shown} of ${total} questions match` : `${total} questions`}
      </p>
      {searching && shown === 0 ? (
        <p className="mt-3 rounded-lg border border-line bg-surface p-3 text-sm text-ink-2">
          No questions match that. Try another word, or{" "}
          <a href="#contact" className="font-medium text-accent-text underline-offset-2 hover:underline">
            ask us directly
          </a>
          .
        </p>
      ) : null}
    </div>
  );
}
