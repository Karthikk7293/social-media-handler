import type { Metadata } from "next";
import { AddAccountButton } from "@/components/accounts/add-account-dialog";
import { ConnectNotice, noticeFrom } from "@/components/accounts/connect-notice";
import { PlatformSection } from "@/components/accounts/platform-section";
import { SyncAllButton } from "@/components/accounts/sync-all-button";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/server/auth/session";
import { REQUIRED_ENV, appUrl, config, envPresence } from "@/server/env";
import { getWorkspaceMode } from "@/server/services/workspace-mode";
import { PLATFORMS } from "@/lib/platforms/meta";
import { getAdapter } from "@/server/platforms/registry";

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const [mode, params] = await Promise.all([getWorkspaceMode(), searchParams]);
  const xReadsOn = config().xEnableReads;
  const base = appUrl();

  const notice = noticeFrom(params, { xReadsOn, keysFor: (p) => REQUIRED_ENV[p] });

  const connected = mode.accounts.length;
  const platformsLive = PLATFORMS.filter((p) => mode.platforms[p].state === "connected").length;
  // Only accounts whose numbers are live can be synced (X needs paid reads switched on).
  const syncable = PLATFORMS.flatMap((p) => (mode.platforms[p].liveData ? mode.platforms[p].accounts.map((a) => a.id) : []));

  const summary = !mode.storage
    ? "These are the demo workspace's sample accounts. Once the workspace is live, connect as many Instagram, Facebook, YouTube and X accounts as you manage; each one syncs and can be removed on its own."
    : connected === 0
      ? "Connect the Instagram, Facebook, YouTube and X accounts you manage. You can add several per platform; each one syncs and can be removed on its own."
      : `${connected} ${connected === 1 ? "account" : "accounts"} connected across ${platformsLive} ${platformsLive === 1 ? "platform" : "platforms"}. Add more at any time; each one syncs and can be removed on its own.`;

  return (
    <>
      <PageHeader
        title="Accounts"
        description={summary}
        badge={
          !mode.storage ? (
            <DemoBadge reason="Demo accounts. Add sign-in, MongoDB and the encryption key to connect your real accounts." />
          ) : null
        }
        actions={
          <>
            {mode.storage ? (
              <SyncAllButton
                accountIds={syncable}
                disabledReason={syncable.length === 0 ? "No connected account has live data to sync yet." : null}
              />
            ) : null}
            <AddAccountButton />
          </>
        }
      />

      {notice ? <ConnectNotice notice={notice} /> : null}

      <div className="grid gap-5 xl:grid-cols-2">
        {PLATFORMS.map((platform) => (
          <PlatformSection
            key={platform}
            platform={platform}
            mode={mode.platforms[platform]}
            redirectUri={`${base}/api/connect/${platform}/callback`}
            env={envPresence(REQUIRED_ENV[platform])}
            scopes={getAdapter(platform).scopes}
            xReadsOn={xReadsOn}
          />
        ))}
      </div>
    </>
  );
}
