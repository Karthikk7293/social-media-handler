import Link from "next/link";
import { BrandPanel } from "@/components/auth/brand-panel";
import { Logo } from "@/components/shell/logo";
import { SITE_NAME } from "@/lib/site";

/**
 * Sign in and sign up: the form on the left with a minimal header, and a
 * product panel on the right on wide screens. Outside the marketing layout,
 * so there's no site navigation to pull people away from the form.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex min-h-dvh flex-col px-5 sm:px-10">
        <header className="flex h-16 shrink-0 items-center">
          <Link href="/" aria-label={`${SITE_NAME} home`} className="rounded-lg">
            <Logo />
          </Link>
        </header>

        <main id="main" className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">{children}</div>
        </main>

        <footer className="flex flex-wrap items-center gap-x-5 gap-y-2 py-6 text-xs text-ink-3">
          <span>© 2026 {SITE_NAME}</span>
          <Link href="/terms" className="hover:text-ink">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-ink">
            Privacy
          </Link>
          <Link href="/refunds" className="hover:text-ink">
            Refunds
          </Link>
          <Link href="/faq" className="hover:text-ink">
            FAQ
          </Link>
          <Link href="/contact" className="hover:text-ink">
            Contact
          </Link>
        </footer>
      </div>

      <BrandPanel />
    </div>
  );
}
