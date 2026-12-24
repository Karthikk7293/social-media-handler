"use client";

import * as Tabs from "@radix-ui/react-tabs";
import type { ReactNode } from "react";
import { Check } from "lucide-react";

export interface TourPanel {
  id: string;
  label: string;
  /** A rendered icon element (server components can't pass components). */
  icon: ReactNode;
  title: string;
  body: string;
  points: string[];
  /** The static screen mock. */
  mock: ReactNode;
}

/**
 * The product tour's tab switcher. Radix Tabs gives the tablist roles and
 * arrow-key navigation. Every panel stays in the HTML (forceMount) so the
 * text is crawlable and switching is instant; inactive ones are hidden.
 */
export function ProductTourTabs({ panels }: { panels: TourPanel[] }) {
  return (
    <Tabs.Root defaultValue={panels[0]?.id}>
      <Tabs.List
        aria-label="Product tour"
        className="mx-auto grid max-w-2xl grid-cols-2 gap-1 rounded-2xl border border-line bg-surface p-1 shadow-sm sm:flex sm:rounded-full"
      >
        {panels.map((p) => (
          <Tabs.Trigger
            key={p.id}
            value={p.id}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-ink-2 transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-ink data-[state=inactive]:hover:bg-surface-2 data-[state=inactive]:hover:text-ink sm:rounded-full"
          >
            {p.icon}
            {p.label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>

      {panels.map((p) => (
        <Tabs.Content
          key={p.id}
          value={p.id}
          forceMount
          className="lp-tab-panel mt-10 grid items-center gap-10 rounded-2xl data-[state=inactive]:hidden lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:gap-12"
        >
          <div>
            <h3 className="text-2xl font-semibold tracking-tight">{p.title}</h3>
            <p className="mt-3 text-ink-2">{p.body}</p>
            <ul className="mt-6 flex flex-col gap-3">
              {p.points.map((point) => (
                <li key={point} className="flex gap-3 text-sm">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
                    <Check className="size-3.5" aria-hidden />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">{p.mock}</div>
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
