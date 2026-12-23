import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Sidebar } from "@/components/shell/sidebar";
import { requireUser } from "@/lib/auth/session";
import { getWorkspaceMode } from "@/lib/mode";
import { signOutAction } from "@/app/actions/auth";

/** The workspace is private (or sample data in demo mode): keep every app page out of search results. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Every app page depends on the session and on which keys are set, so never prerender one at build time.
  await connection();
  const user = await requireUser();
  const mode = await getWorkspaceMode();

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <Sidebar live={mode.storage} userEmail={user?.email ?? null} signOut={user ? signOutAction : null} />
      <div className="flex min-w-0 flex-1 flex-col">
        {!mode.storage ? (
          <div className="no-print border-b border-warn/40 bg-warn-soft px-4 py-2.5 text-sm text-ink lg:px-8">
            <strong className="font-semibold">Demo workspace.</strong> Everything you see is sample data, and nothing you do is saved
            or posted.{" "}
            <Link href="/settings" className="font-medium text-accent-text underline underline-offset-2">
              Add your keys to go live
            </Link>
          </div>
        ) : null}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
