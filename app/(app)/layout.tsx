import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AddAccountProvider } from "@/components/accounts/add-account-dialog";
import type { ShellAccess, ShellViewer } from "@/components/shell/nav";
import { Sidebar } from "@/components/shell/sidebar";
import { getAddAccountOptions } from "@/lib/accounts-ui";
import { can } from "@/server/auth/access";
import { REQUEST_PATH_HEADER } from "@/server/auth/return-to";
import { welcomePath } from "@/server/auth/sign-in-rules";
import { getViewer, type Viewer } from "@/server/auth/viewer";
import { config } from "@/server/env";
import { getWorkspaceMode } from "@/server/services/workspace-mode";
import "./app.css";

/** The workspace is private: keep every app page out of search results. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Only what the sidebar shows. Never the workspace id, the user id or anything else from the session. */
function shellViewer(viewer: Viewer): ShellViewer {
  return viewer.kind === "user"
    ? { kind: "user", role: viewer.role, email: viewer.email, name: viewer.name, picture: viewer.picture }
    : { kind: "setup" };
}

const bannerLink = "font-medium text-accent-text underline underline-offset-2";

/** Before sign-in, MongoDB and the encryption key are set, only Setup is open; visitors get the interactive demo. */
function SetupBanner() {
  return (
    <div className="no-print border-b border-warn/40 bg-warn-soft px-4 py-2.5 text-sm text-ink lg:px-8">
      <strong className="font-semibold">Not live yet.</strong> Nobody can sign in until the keys below are set, so
      visitors see the{" "}
      <Link href="/demo" className={bannerLink}>
        interactive demo
      </Link>{" "}
      instead of the app.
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
  // Signed-out visitors see the interactive demo (proxy.ts normally sends them there first, with ?next=).
  const viewer = await getViewer();
  if (!viewer) redirect("/demo");
  // No date of birth yet (a Google sign-up): finish the profile first, then come back to this page.
  if (viewer.kind === "user" && viewer.needsProfile) redirect(welcomePath((await headers()).get(REQUEST_PATH_HEADER)));
  const mode = await getWorkspaceMode();
  const access: ShellAccess = {
    workspace: can(viewer, "workspace:read"),
    setup: can(viewer, "setup:view"),
  };
  const addAccount = getAddAccountOptions(mode, { xReadsOn: config().xEnableReads, canSetup: access.setup });

  return (
    <AddAccountProvider data={addAccount}>
      <div className="app-shell flex min-h-dvh flex-col lg:flex-row">
        <Sidebar viewer={shellViewer(viewer)} access={access} />
        <div className="flex min-w-0 flex-1 flex-col">
          {viewer.kind === "setup" ? <SetupBanner /> : null}
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
    </AddAccountProvider>
  );
}
