import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { AddAccountProvider } from "@/components/accounts/add-account-dialog";
import { Sidebar } from "@/components/shell/sidebar";
import { getAddAccountOptions } from "@/lib/accounts-ui";
import { requireUser } from "@/server/auth/session";
import { config } from "@/server/env";
import { getWorkspaceMode } from "@/server/services/workspace-mode";
import { signOutAction } from "@/app/actions/auth";
import "./app.css";

/** The workspace is private (or sample data in demo mode): keep every app page out of search results. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/*
 * Navigation: every page has its own loading.tsx next to it (a skeleton of
 * that page), and there is deliberately no app/(app)/loading.tsx. Prefetching
 * a dynamic route stops at the first loading boundary, so a shared one here
 * would show a generic skeleton first and the page's own one second.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Every app page depends on the session and on which keys are set, so never prerender one at build time.
  await connection();
  const user = await requireUser();
  const mode = await getWorkspaceMode();
  const addAccount = getAddAccountOptions(mode, { xReadsOn: config().xEnableReads });

  return (
    <AddAccountProvider data={addAccount}>
      <div className="app-shell flex min-h-dvh flex-col lg:flex-row">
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
    </AddAccountProvider>
  );
}
