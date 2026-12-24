import { CalendarClock, ChartLine, Check, Inbox } from "lucide-react";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { PLATFORMS } from "@/lib/platforms/meta";

const POINTS = [
  "Schedule posts, carousels, Stories, Reels and Shorts",
  "Reply to comments and messages from one inbox",
  "Follow reach and engagement for every account",
];

const FORMATS = ["Post", "Story", "Reel", "Short"];

/** A skeleton line of text. */
function Line({ className }: { className: string }) {
  return <span className={`block h-2 rounded-full bg-surface-3 ${className}`} />;
}

/**
 * A sketch of the product built from the design tokens: a scheduled post,
 * a reach trend and the inbox. Decorative, so it carries no numbers.
 */
function ProductSketch() {
  return (
    <div aria-hidden className="relative mt-10 h-[22rem] select-none">
      {/* Scheduled post */}
      <div className="absolute top-8 left-0 z-10 w-[19rem] rounded-2xl border border-line bg-plane p-4 shadow-[0_24px_60px_-32px_rgba(0,0,0,0.45)]">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-text">
            <CalendarClock className="size-3.5" />
            Scheduled
          </span>
          <span className="flex -space-x-1">
            {PLATFORMS.map((p) => (
              <PlatformIcon key={p} platform={p} size={18} className="ring-2 ring-plane" />
            ))}
          </span>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <Line className="w-[92%]" />
          <Line className="w-[78%]" />
          <Line className="w-[54%]" />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <span className="aspect-square rounded-lg bg-[linear-gradient(135deg,var(--accent-soft),var(--surface-3))]" />
          <span className="aspect-square rounded-lg bg-[linear-gradient(160deg,var(--surface-3),var(--accent-soft))]" />
          <span className="aspect-square rounded-lg bg-[linear-gradient(200deg,var(--accent-soft),var(--surface-2))]" />
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {FORMATS.map((f, i) => (
            <span
              key={f}
              className={
                i === 0
                  ? "rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-ink"
                  : "rounded-md border border-line bg-surface px-2 py-0.5 text-xs text-ink-2"
              }
            >
              {f}
            </span>
          ))}
        </div>
      </div>

      {/* Reach trend */}
      <div className="absolute top-0 right-0 z-20 w-[13rem] rotate-[1.5deg] rounded-2xl border border-line bg-surface p-4 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.45)]">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2">
          <ChartLine className="size-3.5 text-accent-text" />
          Reach
        </span>
        <svg viewBox="0 0 160 56" className="mt-3 h-14 w-full">
          <line x1="0" y1="55.5" x2="160" y2="55.5" stroke="var(--chart-axis)" strokeWidth="1" />
          <path d="M0 44 L20 40 L40 42 L60 33 L80 35 L100 25 L120 27 L140 16 L160 12 L160 56 L0 56 Z" fill="var(--chart-1-wash)" />
          <path
            d="M0 44 L20 40 L40 42 L60 33 L80 35 L100 25 L120 27 L140 16 L160 12"
            fill="none"
            stroke="var(--chart-1)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="mt-3 flex flex-col gap-1.5">
          <Line className="w-3/4" />
          <Line className="w-1/2" />
        </div>
      </div>

      {/* Inbox */}
      <div className="absolute right-3 bottom-0 z-20 w-[15.5rem] -rotate-1 rounded-2xl border border-line bg-surface p-4 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.45)]">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2">
          <Inbox className="size-3.5 text-accent-text" />
          Inbox
        </span>
        <ul className="mt-3 flex flex-col gap-3">
          {(["instagram", "youtube"] as const).map((p, i) => (
            <li key={p} className="flex items-center gap-2.5">
              <span className="relative shrink-0">
                <span className="block size-7 rounded-full bg-surface-3" />
                <PlatformIcon platform={p} size={14} className="absolute -right-1 -bottom-1 rounded ring-2 ring-surface" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Line className={i === 0 ? "w-4/5" : "w-3/5"} />
                <Line className={i === 0 ? "w-1/2" : "w-2/3"} />
              </span>
              {i === 0 ? (
                <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-ink">Reply</span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The right-hand side of the sign-in and sign-up pages on wide screens. Hidden on small screens. */
export function BrandPanel() {
  return (
    <aside aria-label="What Social Media Handler does" className="relative hidden overflow-hidden border-l border-line bg-surface lg:flex lg:items-center">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 [background-image:radial-gradient(var(--line-strong)_1px,transparent_1px)] [background-size:22px_22px] opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_75%)]"
      />
      <div aria-hidden className="pointer-events-none absolute -top-40 -right-32 size-[32rem] rounded-full bg-accent/15 blur-3xl" />

      <div className="relative mx-auto w-full max-w-xl px-12 py-16 xl:px-16">
        <p className="text-sm font-medium text-accent-text">Instagram, Facebook, YouTube and X</p>
        <h2 className="mt-3 text-3xl leading-tight font-semibold tracking-tight text-balance">Every account you run, in one place.</h2>
        <p className="mt-3 max-w-md text-ink-2">
          Plan what goes out, answer the people who reply, and see what&apos;s working, without switching between apps.
        </p>

        <ProductSketch />

        <ul className="mt-10 flex flex-col gap-3 text-sm text-ink">
          {POINTS.map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
                <Check className="size-3.5" aria-hidden />
              </span>
              {point}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
