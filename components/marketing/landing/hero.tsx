import Link from "next/link";
import { ArrowRight, CalendarDays, ChartLine, CircleCheck, Inbox, LayoutDashboard, Plug, SquarePen } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { PlatformIcon, PlatformLabel } from "@/components/ui/platform-icon";
import { PLATFORMS } from "@/lib/platforms/meta";
import type { Platform } from "@/lib/types";
import { MockDelta, MockFrame, areaPath, chartPoints, linePath } from "./mock-frame";

/**
 * The first screen: message, calls to action, platforms and a static picture
 * of the dashboard. No scroll reveal here: this is the LCP block.
 */
export function Hero({ secondary }: { secondary: { href: string; label: string } }) {
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden">
      <div aria-hidden className="lp-hero-glow absolute inset-0 -z-10" />
      <div aria-hidden className="lp-grid-bg absolute inset-x-0 top-0 -z-10 h-[38rem]" />
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-10 pb-20 lg:grid-cols-[1fr_1.08fr] lg:gap-14 lg:pt-16 lg:pb-24">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-2">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden />
            Now with Stories, Reels and Shorts
          </p>
          <h1 id="hero-title" className="mt-5 text-4xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-5xl lg:text-[3.4rem]">
            Plan, publish and measure your social media in one place.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-pretty text-ink-2">
            Instagram, Facebook, YouTube and X: analytics, a content calendar, scheduled posting and one inbox for every
            comment and message.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className={buttonClass("primary", "md", "h-11 px-5 text-[15px]")}>
              Get started
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            {/* A plain link: the demo entry sets a cookie, so it must only run when clicked, never on prefetch. */}
            <a href={secondary.href} className={buttonClass("secondary", "md", "h-11 px-5 text-[15px]")}>
              {secondary.label}
            </a>
          </div>
          <div className="mt-10">
            <p className="text-xs font-medium tracking-wide text-ink-3 uppercase">Works with</p>
            <ul className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3" aria-label="Supported platforms">
              {PLATFORMS.map((p) => (
                <li key={p}>
                  <PlatformLabel platform={p} />
                </li>
              ))}
            </ul>
          </div>
        </div>
        <HeroPreview />
      </div>
    </section>
  );
}

/** Daily views for the chart: a steady climb with some noise. Sample data. */
const VIEWS = [31, 33, 32, 35, 34, 37, 36, 40, 38, 42, 41, 45, 44, 47, 46, 50, 53, 52, 56, 59];

const PLATFORM_ROWS: { platform: Platform; followers: string; change: string; share: number }[] = [
  { platform: "instagram", followers: "21.6K", change: "2.4%", share: 100 },
  { platform: "facebook", followers: "9.8K", change: "0.9%", share: 45 },
  { platform: "youtube", followers: "4.4K", change: "3.1%", share: 21 },
  { platform: "x", followers: "2.6K", change: "0.6%", share: 12 },
];

const SIDEBAR = [
  { icon: LayoutDashboard, label: "Dashboard", active: true },
  { icon: ChartLine, label: "Analytics" },
  { icon: SquarePen, label: "Compose" },
  { icon: CalendarDays, label: "Calendar" },
  { icon: Inbox, label: "Inbox", count: 4 },
  { icon: Plug, label: "Accounts" },
];

const W = 360;
const H = 120;

function HeroPreview() {
  const points = chartPoints(VIEWS, W, H, 12);
  const end = points[points.length - 1];

  return (
    <div className="relative">
      <MockFrame label="The dashboard in the demo workspace: followers, views and engagement for a sample shop, Lumen & Leaf, across Instagram, Facebook, YouTube and X." title="Lumen & Leaf · Dashboard">
        <div className="grid sm:grid-cols-[8.5rem_minmax(0,1fr)]">
          <div className="hidden border-r border-line p-2.5 sm:block">
            <ul className="flex flex-col gap-0.5">
              {SIDEBAR.map((item) => (
                <li
                  key={item.label}
                  className={
                    item.active
                      ? "flex items-center gap-2 rounded-md bg-accent-soft px-2 py-1.5 text-xs font-medium text-accent-text"
                      : "flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-ink-2"
                  }
                >
                  <item.icon className="size-3.5 shrink-0" aria-hidden />
                  {item.label}
                  {item.count ? (
                    <span className="tabular ml-auto rounded-full bg-accent px-1.5 text-[10px] leading-4 font-semibold text-accent-ink">{item.count}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Overview</p>
              <span className="rounded-md border border-line px-2 py-0.5 text-[11px] text-ink-2">Last 30 days</span>
            </div>

            <dl className="mt-3 grid grid-cols-3 gap-2">
              {[
                { label: "Followers", value: "38.5K", change: "2.1%" },
                { label: "Views", value: "412K", change: "8.4%" },
                { label: "Engagement", value: "4.6%", change: "0.3 pts" },
              ].map((t) => (
                <div key={t.label} className="min-w-0 rounded-lg border border-line p-2.5">
                  <dt className="truncate text-[11px] text-ink-2">{t.label}</dt>
                  <dd>
                    <span className="block text-lg leading-tight font-semibold tracking-tight">{t.value}</span>
                    <MockDelta value={t.change} className="text-[11px]" />
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-3 rounded-lg border border-line p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-medium">Views per day</p>
                <p className="text-[11px] text-ink-2">
                  <span className="font-semibold text-ink">5.9K</span> today
                </p>
              </div>
              <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 block h-auto w-full overflow-visible">
                {[30, 60, 90].map((y) => (
                  <line key={y} x1="0" y1={y} x2={W} y2={y} stroke="var(--chart-grid)" strokeWidth="1" />
                ))}
                <line x1="0" y1={H - 0.5} x2={W} y2={H - 0.5} stroke="var(--chart-axis)" strokeWidth="1" />
                <path d={areaPath(points, H)} fill="var(--chart-1-wash)" className="lp-fade-in" />
                <path
                  d={linePath(points)}
                  pathLength={1}
                  fill="none"
                  stroke="var(--chart-1)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="lp-draw"
                />
                <circle cx={end[0]} cy={end[1]} r="4" fill="var(--chart-1)" stroke="var(--surface)" strokeWidth="2" className="lp-pop" />
              </svg>
              <div className="mt-1 flex justify-between text-[10px] text-ink-3">
                <span>30 days ago</span>
                <span>Today</span>
              </div>
            </div>

            <div className="mt-3 rounded-lg border border-line p-3">
              <p className="text-xs font-medium">Followers by platform</p>
              <ul className="mt-2.5 flex flex-col gap-2.5">
                {PLATFORM_ROWS.map((r) => (
                  <li key={r.platform} className="grid grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-2.5">
                    <PlatformIcon platform={r.platform} size={16} className="rounded" />
                    <span className="h-2 rounded-r-[4px] bg-chart-1" style={{ width: `${r.share}%` }} />
                    <span className="tabular text-right text-[11px]">
                      <span className="font-semibold">{r.followers}</span> <MockDelta value={r.change} className="text-[10px]" />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </MockFrame>

      <div
        aria-hidden
        className="absolute -bottom-6 -left-4 hidden items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-[0_18px_40px_-20px_rgba(0,0,0,0.4)] sm:flex lg:-left-8"
      >
        <CircleCheck className="size-5 shrink-0 text-good" />
        <span className="text-xs">
          <span className="block font-semibold">Published to 3 accounts</span>
          <span className="text-ink-2">“Monstera Monday” · 9:30 AM</span>
        </span>
        <span className="flex -space-x-1">
          <PlatformIcon platform="instagram" size={18} className="rounded ring-2 ring-surface" />
          <PlatformIcon platform="facebook" size={18} className="rounded ring-2 ring-surface" />
          <PlatformIcon platform="x" size={18} className="rounded ring-2 ring-surface" />
        </span>
      </div>
    </div>
  );
}
