import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { AddAccountProvider } from "@/components/accounts/add-account-dialog";
import type { ShellAccess, ShellViewer } from "@/components/shell/nav";
import { Sidebar } from "@/components/shell/sidebar";
import { getAddAccountOptions } from "@/lib/accounts-ui";
import { can } from "@/server/auth/access";
import { requireViewer, type Viewer } from "@/server/auth/viewer";
import { config } from "@/server/env";
import { getWorkspaceMode } from "@/server/services/workspace-mode";
import "./app.css";

/** The workspace is private (or sample data in demo mode): keep every app page out of search results. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Only what the sidebar shows. Never the workspace id, the user id or anything else from the session. */
function shellViewer(viewer: Viewer): ShellViewer {
  return viewer.kind === "user"
    ? { kind: "user", role: viewer.role, email: viewer.email, name: viewer.name, picture: viewer.picture }
    : { kind: "demo", reason: viewer.reason };
}

const bannerLink = "font-medium text-accent-text underline underline-offset-2";

function DemoBanner({ reason }: { reason: "setup" | "visitor" }) {
  return (
    <div className="no-print border-b border-warn/40 bg-warn-soft px-4 py-2.5 text-sm text-ink lg:px-8">
      <strong className="font-semibold">Demo workspace.</strong>{" "}
      {reason === "setup" ? (
        <>
          Everything you see is sample data, and nothing you do is saved or posted.{" "}
          <Link href="/setup" className={bannerLink}>
            Add your keys to go live
          </Link>
        </>
      ) : (
        <>
          This is sample data.{" "}
          <Link href="/login" className={bannerLink}>
            Sign in
          </Link>{" "}
          or{" "}
          <Link href="/signup" className={bannerLink}>
            get early access
          </Link>{" "}
          to use your own accounts.
        </>
      )}
    </div>
  );
}

/*
 * Navigation: every page has its own loading.tsx next to it (a skeleton of
 * that page), and there is deliberately no app/(app)/loading.tsx. Prefetching
 * a dynamic route stops at the first loading boundary, so a shared one here
 * would show a generic skeleton first and the page's own one second.
 *
 * This layout's check only shapes the shell. Layouts don't re-render on every
 * navigation, so each page and service checks the viewer again itself.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Every app page depends on the session and on which keys are set, so never prerender one at build time.
  await connection();
  const viewer = await requireViewer();
  const mode = await getWorkspaceMode();
  const access: ShellAccess = {
    setup: can(viewer, "setup:view"),
    signups: can(viewer, "signups:view"),
    settings: viewer.kind === "user",
  };
  const addAccount = getAddAccountOptions(mode, { xReadsOn: config().xEnableReads, canSetup: access.setup });

  return (
    <AddAccountProvider data={addAccount}>
      <div className="app-shell flex min-h-dvh flex-col lg:flex-row">
        <Sidebar viewer={shellViewer(viewer)} access={access} />
        <div className="flex min-w-0 flex-1 flex-col">
          {viewer.kind === "demo" ? <DemoBanner reason={viewer.reason} /> : null}
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
    </AddAccountProvider>
  );
}
