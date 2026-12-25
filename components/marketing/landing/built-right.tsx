import { ArrowUpRight, BadgeCheck, CodeXml, Database, KeyRound, Lock, type LucideIcon } from "lucide-react";
import { SectionHeading } from "./section-heading";

interface Point {
  icon: LucideIcon;
  title: string;
  body: string;
  link?: { href: string; label: string };
}

/** Security and trust, stated as facts about how the app works. No badges or certifications. */
export function BuiltRight({ repoUrl }: { repoUrl: string }) {
  const points: Point[] = [
    {
      icon: Lock,
      title: "Encrypted account tokens",
      body: "The tokens that let the app post for you are encrypted with AES-256-GCM before they are stored.",
    },
    {
      icon: KeyRound,
      title: "Safe sign-in",
      body: "Sign up with Google, or with your email and a password that's stored only as a salted hash and checked against known breaches.",
    },
    {
      icon: Database,
      title: "A private workspace for everyone",
      body: "Your accounts, posts, analytics and inbox stay in your own workspace. Every request is checked against it, so nobody else who signs in can see them.",
    },
    {
      icon: CodeXml,
      title: "Open source",
      body: "Every line is on GitHub, so you can read how your accounts are handled, or run your own copy.",
      link: { href: repoUrl, label: "View the source" },
    },
    {
      icon: BadgeCheck,
      title: "No app review for your own copy",
      body: "Run your own copy, and Meta's development mode is enough for the Instagram and Facebook accounts you own. There is no review to wait for.",
    },
  ];

  return (
    <section aria-labelledby="built-title" className="border-y border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:py-24 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
        <SectionHeading
          id="built-title"
          eyebrow="Built right"
          title="Your accounts, handled with care"
          lead="It holds the keys to your social accounts, so it treats them that way. Here is exactly how."
          align="left"
          className="reveal lg:sticky lg:top-24 lg:self-start"
        />
        <ul className="grid gap-x-8 gap-y-8 sm:grid-cols-2">
          {points.map((p) => (
            <li key={p.title} className="reveal">
              <span className="flex size-10 items-center justify-center rounded-xl border border-line bg-plane text-accent-text">
                <p.icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 font-semibold">{p.title}</h3>
              <p className="mt-1.5 text-sm text-pretty text-ink-2">{p.body}</p>
              {p.link ? (
                <a
                  href={p.link.href}
                  className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent-text hover:underline"
                  rel="noopener"
                >
                  {p.link.label}
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
