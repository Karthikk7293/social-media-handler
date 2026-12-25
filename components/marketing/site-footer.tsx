import Link from "next/link";
import { Logo } from "@/components/shell/logo";
import { FOOTER_GROUPS } from "@/lib/marketing";
import { SITE_NAME, SITE_REPO, legalInfo } from "@/lib/site";

export function SiteFooter() {
  // The business name (LEGAL_NAME), when it's set and differs from the product's: payment providers look for it.
  const { operator } = legalInfo();
  return (
    <footer className="no-print border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-ink-2">
            Plan, publish and measure Instagram, Facebook, YouTube and X from one place.
          </p>
        </div>
        {FOOTER_GROUPS.map((g) => (
          <nav key={g.title} aria-label={g.title}>
            <h2 className="text-sm font-semibold">{g.title}</h2>
            <ul className="mt-3 flex flex-col gap-2 text-sm text-ink-2">
              {g.links.map((l) => (
                <li key={l.href}>
                  {l.plain ? (
                    <a href={l.href} className="hover:text-ink">
                      {l.label}
                    </a>
                  ) : (
                    <Link href={l.href} className="hover:text-ink">
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 text-sm text-ink-3">
          <span>
            © 2026 {SITE_NAME}
            {operator !== SITE_NAME ? <> · Run by {operator}</> : null}
          </span>
          <a href={SITE_REPO} className="hover:text-ink">
            Source on GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
