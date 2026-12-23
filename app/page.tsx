import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, ChartLine, FileChartColumn, Inbox, KeyRound, Plug, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/shell/logo";
import { buttonClass } from "@/components/ui/button";
import { PlatformIcon, PlatformLabel } from "@/components/ui/platform-icon";
import { appUrl, flags } from "@/lib/env";
import { PLATFORMS } from "@/lib/platforms/meta";
import { SITE_DESCRIPTION, SITE_NAME, SITE_REPO, SITE_TITLE } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  // A page's openGraph and twitter replace the layout's (no deep merge), so repeat the shared fields.
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", url: "/", title: SITE_TITLE, description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
};

const FEATURES = [
  {
    icon: ChartLine,
    title: "Analytics",
    body: "Followers, views and engagement for every account, with trends against the previous period and your best posts.",
    href: "/dashboard",
  },
  {
    icon: CalendarDays,
    title: "Compose & schedule",
    body: "Write once, tailor the text per platform, preview it, and schedule it on a content calendar.",
    href: "/compose",
  },
  {
    icon: Inbox,
    title: "Unified inbox",
    body: "Comments, messages and mentions from every platform in one list. Reply without switching apps.",
    href: "/inbox",
  },
  {
    icon: FileChartColumn,
    title: "Reports",
    body: "Pick a date range and download the numbers as CSV, or print a clean report as a PDF.",
    href: "/reports",
  },
];

const STEPS = [
  {
    icon: KeyRound,
    title: "Sign in with Google",
    body: "Only the email addresses you allow can open the workspace.",
  },
  {
    icon: ShieldCheck,
    title: "Add the free services",
    body: "MongoDB for storage, Cloudinary for media and QStash for exact-time scheduling. All have free tiers.",
  },
  {
    icon: Plug,
    title: "Connect your accounts",
    body: "Add as many accounts per platform as you manage. Each platform switches from demo to real numbers once one is connected.",
  },
];

/** Shown on the page and given to search engines as FAQPage data, so the two never drift apart. */
const FAQ = [
  {
    q: "Which social networks does it work with?",
    a: "Instagram (professional accounts), Facebook Pages, YouTube and X. You can connect several accounts on each, for example two Instagram accounts and every Facebook Page you manage.",
  },
  {
    q: "Does it cost anything to run?",
    a: "The app is free and open source, and it runs on the free plans of Vercel, MongoDB Atlas, Cloudinary and Upstash. Only X charges for its API, about a cent per post, because X has no free tier.",
  },
  {
    q: "Do I need Meta's app review to use Instagram and Facebook?",
    a: "No. For accounts you own and manage, Meta's development mode with standard access is enough, so you can connect them without going through app review.",
  },
  {
    q: "Can it publish at an exact time?",
    a: "Yes. With Upstash QStash set up, scheduled posts go out within about a minute of the time you pick. Without it, they go out with the once-a-day job.",
  },
  {
    q: "What do I see before I connect anything?",
    a: "Every screen works straight away with sample data from a demo shop, and each section is marked Demo. Nothing is saved or posted until you add your keys and connect an account.",
  },
];

/** Structured data for the landing page: what the site is, what the app does, and the FAQ. */
function jsonLd(base: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${base}/#website`,
        url: `${base}/`,
        name: SITE_NAME,
        description: SITE_DESCRIPTION,
        inLanguage: "en",
      },
      {
        "@type": "WebApplication",
        "@id": `${base}/#app`,
        name: SITE_NAME,
        url: `${base}/`,
        description: SITE_DESCRIPTION,
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Social media management",
        operatingSystem: "Any (web browser)",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        image: `${base}/opengraph-image`,
        featureList: [
          "Analytics for Instagram, Facebook, YouTube and X",
          "Post composer with per-platform text and previews",
          "Scheduling on a content calendar",
          "Unified inbox for comments, messages and mentions",
          "Reports with CSV export",
          "Several accounts per platform",
        ],
        sameAs: [SITE_REPO],
      },
      {
        "@type": "FAQPage",
        "@id": `${base}/#faq`,
        mainEntity: FAQ.map(({ q, a }) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      },
    ],
  };
}

/** A static preview of the dashboard, plainly labelled as the demo workspace. */
function PreviewCard() {
  const rows = [
    { platform: "instagram" as const, followers: "18.9K", change: "+2.4%", bar: 92 },
    { platform: "facebook" as const, followers: "9,812", change: "+0.9%", bar: 48 },
    { platform: "youtube" as const, followers: "4,431", change: "+3.1%", bar: 61 },
    { platform: "x" as const, followers: "2,640", change: "+0.6%", bar: 35 },
  ];
  return (
    <div aria-hidden className="rounded-2xl border border-line bg-surface p-5 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)]">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">Followers by platform</p>
        <span className="rounded-full border border-warn/60 bg-warn-soft px-2 py-0.5 text-xs font-semibold">Demo workspace</span>
      </div>
      <ul className="mt-4 flex flex-col gap-3.5">
        {rows.map((r) => (
          <li key={r.platform} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3">
            <PlatformLabel platform={r.platform} />
            <span className="h-2.5 rounded-full bg-surface-2">
              <span className="block h-full rounded-full bg-chart-1" style={{ width: `${r.bar}%` }} />
            </span>
            <span className="tabular text-right text-sm">
              <span className="font-semibold">{r.followers}</span> <span className="text-good">{r.change}</span>
            </span>
          </li>
        ))}
      </ul>
      <svg viewBox="0 0 320 90" className="mt-5 h-24 w-full">
        <line x1="0" y1="89.5" x2="320" y2="89.5" stroke="var(--chart-axis)" strokeWidth="1" />
        <line x1="0" y1="45" x2="320" y2="45" stroke="var(--chart-grid)" strokeWidth="1" />
        <path
          d="M0 70 L27 66 L53 68 L80 58 L107 61 L133 50 L160 53 L187 42 L213 45 L240 33 L267 36 L293 24 L320 20 L320 90 L0 90 Z"
          fill="var(--chart-1-wash)"
        />
        <path
          d="M0 70 L27 66 L53 68 L80 58 L107 61 L133 50 L160 53 L187 42 L213 45 L240 33 L267 36 L293 24 L320 20"
          fill="none"
          stroke="var(--chart-1)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export default function HomePage() {
  const authOn = flags.auth();
  const cta = authOn ? { href: "/login", label: "Sign in" } : { href: "/dashboard", label: "Open the dashboard" };

  return (
    <div className="min-h-dvh">
      <script
        type="application/ld+json"
        // Escapes "<" so no string in the data can close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(appUrl())).replace(/</g, "\\u003c") }}
      />
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <nav aria-label="Site" className="flex items-center gap-1 sm:gap-2">
          <a href="#features" className={buttonClass("ghost", "sm", "hidden sm:inline-flex")}>
            Features
          </a>
          <a href="#live" className={buttonClass("ghost", "sm", "hidden sm:inline-flex")}>
            How it goes live
          </a>
          <a href="#faq" className={buttonClass("ghost", "sm", "hidden md:inline-flex")}>
            FAQ
          </a>
          <Link href={cta.href} className={buttonClass("primary", "sm")}>
            {cta.label}
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-10 pb-20 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
          <div>
            <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">
              Plan, publish and measure your social media in one place.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-ink-2">
              Instagram, Facebook, YouTube and X: analytics, a content calendar, scheduled posting and one inbox for every
              comment and message.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={cta.href} className={buttonClass("primary", "md", "h-11 px-5")}>
                {cta.label}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <a href="#live" className={buttonClass("secondary", "md", "h-11 px-5")}>
                How it goes live
              </a>
            </div>
            <ul className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3" aria-label="Supported platforms">
              {PLATFORMS.map((p) => (
                <li key={p}>
                  <PlatformLabel platform={p} />
                </li>
              ))}
            </ul>
          </div>
          <PreviewCard />
        </section>

        <section id="features" className="border-y border-line bg-surface">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <h2 className="text-2xl font-semibold tracking-tight">Everything a social media manager does every day</h2>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((f) => (
                <Link key={f.title} href={f.href} className="group rounded-xl border border-line bg-plane p-5 transition-colors hover:border-line-strong">
                  <f.icon className="size-5 text-accent-text" aria-hidden />
                  <h3 className="mt-4 font-semibold">{f.title}</h3>
                  <p className="mt-1.5 text-sm text-ink-2">{f.body}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent-text">
                    Open
                    <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section id="live" className="mx-auto max-w-6xl px-5 py-20">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr]">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Demo until you connect</h2>
              <p className="mt-3 text-ink-2">
                Every screen works from day one. Until a service or account is connected, its section shows sample data
                marked <span className="rounded-full border border-warn/60 bg-warn-soft px-1.5 py-px text-xs font-semibold text-ink">Demo</span>.
                Nothing is saved or posted in demo mode.
              </p>
              <div className="mt-6 flex items-center gap-2">
                {PLATFORMS.map((p) => (
                  <PlatformIcon key={p} platform={p} size={28} />
                ))}
              </div>
            </div>
            <ol className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-4 rounded-xl border border-line bg-surface p-5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-text">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="flex items-center gap-2 font-semibold">
                      <s.icon className="size-4 text-ink-3" aria-hidden />
                      {s.title}
                    </h3>
                    <p className="mt-1 text-sm text-ink-2">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-title" className="border-t border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 lg:grid-cols-[1fr_2fr]">
            <div>
              <h2 id="faq-title" className="text-2xl font-semibold tracking-tight">
                Questions
              </h2>
              <p className="mt-3 text-ink-2">What it works with, what it costs to run, and what happens before you connect anything.</p>
            </div>
            <div className="divide-y divide-line">
              {FAQ.map(({ q, a }) => (
                <div key={q} className="py-5 first:pt-0 last:pb-0">
                  <h3 className="font-semibold">{q}</h3>
                  <p className="mt-1.5 text-ink-2">{a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-ink-2">
          <span>Social Media Handler</span>
          <a href={SITE_REPO} className="hover:text-ink">
            Source on GitHub
          </a>
        </div>
      </footer>
    </div>
  );
}
