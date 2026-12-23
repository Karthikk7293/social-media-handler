import Link from "next/link";
import { Logo } from "@/components/shell/logo";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-1 text-sm text-ink-2">The page you were looking for doesn&apos;t exist or has moved.</p>
      </div>
      <Link href="/dashboard" className={buttonClass("primary")}>
        Go to the dashboard
      </Link>
    </main>
  );
}
