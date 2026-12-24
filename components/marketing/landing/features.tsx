import {
  CalendarDays,
  ChartLine,
  Clapperboard,
  FileChartColumn,
  FlaskConical,
  Inbox,
  SquarePen,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { SectionHeading } from "./section-heading";

interface Feature {
  icon: LucideIcon;
  title: string;
  body: string;
  isNew?: boolean;
}

const FEATURES: Feature[] = [
  {
    icon: ChartLine,
    title: "Analytics",
    body: "Followers, views and engagement for every account, compared with the previous period, with your best posts on top.",
  },
  {
    icon: SquarePen,
    title: "Compose & schedule",
    body: "Write once, change the text for any platform, preview it, then publish now or schedule it for the minute you choose.",
  },
  {
    icon: Clapperboard,
    title: "Stories, Reels and Shorts",
    body: "Post Instagram and Facebook Stories, Instagram Reels and YouTube Shorts from the same composer as your regular posts.",
    isNew: true,
  },
  {
    icon: CalendarDays,
    title: "Content calendar",
    body: "Drafts, scheduled and published posts on one month view. Drag a post to another day to move it.",
  },
  {
    icon: Inbox,
    title: "Unified inbox",
    body: "Comments, DMs and mentions from every platform in one list. Reply from the right account without switching apps.",
  },
  {
    icon: FileChartColumn,
    title: "Reports",
    body: "Pick a date range, then download the numbers as CSV or print a clean report as a PDF.",
  },
  {
    icon: UsersRound,
    title: "Multiple accounts per platform",
    body: "Two Instagram accounts, every Facebook Page you manage, more than one channel. Filter analytics and the inbox by account.",
  },
  {
    icon: FlaskConical,
    title: "Demo until you connect",
    body: "Every screen works from the first minute with sample data marked Demo. Nothing is saved or posted until you connect.",
  },
];

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="border-y border-line bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
        <SectionHeading
          id="features-title"
          eyebrow="Features"
          title="Everything a social media manager does every day"
          lead="Built around the work itself: plan it, post it, answer people, and see what worked."
          className="reveal"
        />
        <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <li
              key={f.title}
              className="reveal group rounded-2xl border border-line bg-plane p-5 transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-[0_12px_32px_-20px_rgba(0,0,0,0.35)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                  <f.icon className="size-5" aria-hidden />
                </span>
                {f.isNew ? (
                  <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-ink">New</span>
                ) : null}
              </div>
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-pretty text-ink-2">{f.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
