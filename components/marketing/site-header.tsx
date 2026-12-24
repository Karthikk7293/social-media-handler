import Link from "next/link";
import { Logo } from "@/components/shell/logo";
import { buttonClass } from "@/components/ui/button";
import { MARKETING_NAV } from "@/lib/marketing";
import { MobileMenu } from "./mobile-menu";

/**
 * Sticky header for the public pages. `.site-header` (globals.css) fades its
 * background and border in as the page scrolls, with CSS only.
 */
export function SiteHeader() {
  return (
    <header className="site-header no-print sticky top-0 z-40">
      <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
        <Link href="/" aria-label="Social Media Handler home" className="shrink-0">
          <Logo />
        </Link>
        <nav aria-label="Site" className="hidden items-center gap-1 md:flex">
          {MARKETING_NAV.map((l) => (
            <Link key={l.href} href={l.href} className={buttonClass("ghost", "sm")}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <Link href="/login" className={buttonClass("ghost", "sm")}>
            Sign in
          </Link>
          <Link href="/signup" className={buttonClass("primary", "sm")}>
            Get started
          </Link>
        </div>
        <MobileMenu links={MARKETING_NAV} />
      </div>
    </header>
  );
}
