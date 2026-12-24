import type { CSSProperties } from "react";
import { CalendarDays, ChartLine, Plug, RotateCcw, Send, SquarePen, type LucideIcon } from "lucide-react";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { PLATFORMS } from "@/lib/platforms/meta";
import { SectionHeading } from "./section-heading";

interface Step {
  icon: LucideIcon;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    icon: Plug,
    title: "Connect your accounts",
    body: "Sign in to Instagram, Facebook, YouTube and X. Add as many accounts on each as you manage.",
  },
  {
    icon: SquarePen,
    title: "Write once, tailor per platform",
    body: "One draft, with its own text, title or format for each platform, and a preview of how it will look.",
  },
  {
    icon: CalendarDays,
    title: "Schedule on the calendar",
    body: "Pick the minute it should go out. It lands on the calendar, where you can drag it to another day.",
  },
  {
    icon: Send,
    title: "Published at the right minute",
    body: "At the time you picked, it goes out to every account you chose, and each result is shown on the post.",
  },
  {
    icon: ChartLine,
    title: "Analytics and replies come back",
    body: "Views, followers and engagement land on one dashboard; comments, DMs and mentions in one inbox.",
  },
];

/** Index of the publish step, where the platform icons fan out. Must match `3 *` in landing.css. */
const PUBLISH_STEP = 3;

/**
 * The visual explanation of the product: a five-step flow. The content is a
 * plain ordered list; the connectors, glows and icon fan are decorative and
 * hidden from assistive tech. Horizontal from lg up, vertical below. Motion
 * lives in landing.css and only runs without reduced motion.
 */
export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="overflow-hidden">
      <div className="reveal mx-auto max-w-6xl px-5 py-20 sm:py-24">
        <SectionHeading
          id="how-title"
          eyebrow="How it works"
          title="From idea to insight in five steps"
          lead="Connect once. After that, every post follows the same path, and what you learn feeds the next one."
        />

        <ol className="lp-flow mx-auto mt-16 grid max-w-md gap-0 lg:max-w-none lg:grid-cols-5 lg:gap-6">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              style={{ "--lp-i": i } as CSSProperties}
              className="relative flex gap-5 pb-12 last:pb-0 lg:flex-col lg:items-center lg:gap-0 lg:pb-0 lg:text-center"
            >
              <Node icon={step.icon} index={i} />
              {i < STEPS.length - 1 ? <Connector /> : null}
              <div className="min-w-0 pt-1.5 lg:mt-6 lg:pt-0">
                <h3 className="font-semibold">{step.title}</h3>
                <p className="mt-1.5 text-sm text-pretty text-ink-2">{step.body}</p>
                {i === 0 ? <PlatformRow /> : null}
                {i === PUBLISH_STEP ? <PlatformFan /> : null}
              </div>
            </li>
          ))}
        </ol>

        <LoopBack />
      </div>
    </section>
  );
}

/** The step's icon tile, with a glow that lights in sequence. */
function Node({ icon: Icon, index }: { icon: LucideIcon; index: number }) {
  return (
    <div aria-hidden className="relative size-14 shrink-0">
      <span className="lp-node-glow absolute -inset-1.5 rounded-[1.25rem] bg-accent-soft shadow-[0_0_28px_2px_color-mix(in_srgb,var(--accent)_35%,transparent)]" />
      <span className="relative z-10 flex size-14 items-center justify-center rounded-2xl border border-line bg-surface text-accent-text shadow-sm">
        <Icon className="size-6" />
      </span>
      <span className="tabular absolute -top-2 -right-2 z-20 flex size-6 items-center justify-center rounded-full border-2 border-plane bg-accent text-[11px] font-semibold text-accent-ink">
        {index + 1}
      </span>
    </div>
  );
}

/**
 * The line to the next step: a dashed track plus a short accent dash that
 * travels along it. Vertical below lg, horizontal from lg up. `pathLength`
 * makes the dash maths independent of the line's real length.
 * Horizontal: it starts 8px right of this node (50% + 28px + 8px) and stops
 * 8px before the next one, which sits one column plus the 1.5rem gap away.
 */
function Connector() {
  return (
    <>
      <svg aria-hidden width="8" className="absolute top-[4.25rem] left-6 h-[calc(100%-4.75rem)] lg:hidden">
        <line x1="4" y1="0" x2="4" y2="100%" stroke="var(--line-strong)" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" />
        <line x1="4" y1="0" x2="4" y2="100%" pathLength={100} className="lp-pulse" stroke="var(--accent)" strokeWidth="3" />
      </svg>
      <svg
        aria-hidden
        height="8"
        className="absolute top-6 left-[calc(50%+2.25rem)] hidden w-[calc(100%-3rem)] lg:block"
      >
        <line x1="0" y1="4" x2="100%" y2="4" stroke="var(--line-strong)" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" />
        <line x1="0" y1="4" x2="100%" y2="4" pathLength={100} className="lp-pulse" stroke="var(--accent)" strokeWidth="3" />
      </svg>
    </>
  );
}

/** Step 1: the platforms you can connect. */
function PlatformRow() {
  return (
    <ul className="mt-3 flex gap-1.5 lg:justify-center" aria-label="Platforms you can connect">
      {PLATFORMS.map((p) => (
        <li key={p}>
          <PlatformIcon platform={p} size={22} />
        </li>
      ))}
    </ul>
  );
}

/** The publish step: the icons fan out from the middle while the step is lit. */
function PlatformFan() {
  return (
    <span aria-hidden className="mt-3 flex gap-1.5 lg:justify-center">
      {PLATFORMS.map((p, j) => (
        <span
          key={p}
          className="lp-fan-item inline-flex"
          style={{ "--lp-j": j, "--lp-from": `${(1.5 - j) * 28}px` } as CSSProperties}
        >
          <PlatformIcon platform={p} size={22} />
        </span>
      ))}
    </span>
  );
}

/**
 * The loop back to planning. The sentence is real content on every size; the
 * U-shaped return line under the five columns is decorative and lg only.
 */
function LoopBack() {
  return (
    <div className="relative mx-auto mt-10 max-w-md lg:mt-8 lg:max-w-none">
      <div
        aria-hidden
        className="absolute inset-x-[calc((100%-6rem)/10)] -top-2 hidden h-10 rounded-b-3xl border-2 border-t-0 border-dashed border-line-strong lg:block"
      >
        <span className="absolute -top-1.5 -left-[7px] size-3 rotate-45 border-t-2 border-l-2 border-line-strong" />
      </div>
      <p className="relative flex items-center gap-2.5 text-sm text-ink-2 lg:mx-auto lg:w-fit lg:translate-y-5 lg:bg-plane lg:px-4">
        <RotateCcw className="size-4 shrink-0 text-accent-text" aria-hidden />
        Then it starts again: what worked this week shapes next week&rsquo;s plan.
      </p>
    </div>
  );
}
