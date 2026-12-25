import type { Metadata } from "next";
import { AddAccountButton } from "@/components/accounts/add-account-dialog";
import { ConnectNotice, noticeFrom } from "@/components/accounts/connect-notice";
import { PlatformSection } from "@/components/accounts/platform-section";
import { SyncAllButton } from "@/components/accounts/sync-all-button";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PageHeader } from "@/components/ui/page-header";
import { can } from "@/server/auth/access";
import { requireViewer } from "@/server/auth/viewer";
import { REQUIRED_ENV, appUrl, config, envPresence } from "@/server/env";
import { getWorkspaceMode } from "@/server/services/workspace-mode";
import { SIGN_IN_TO_CONNECT_HREF, accountsAudience, setupHref } from "@/lib/accounts-ui";
import { PLATFORMS } from "@/lib/platforms/meta";
import { getAdapter } from "@/server/platforms/registry";

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer();
  const [mode, params] = await Promise.all([getWorkspaceMode(), searchParams]);
  // Demo vs real comes from the viewer (through the workspace mode), never from which keys are set.
  const audience = accountsAudience(mode);
  // Which keys are set and the developer-app steps are Setup information: admins only once the app is live.
  const canSetup = can(viewer, "setup:view");
  const xReadsOn = config().xEnableReads;
  const base = appUrl();

  const notice = noticeFrom(params, { xReadsOn, keysFor: (p) => REQUIRED_ENV[p], audience, canSetup });

  const connected = mode.accounts.length;
  const platformsLive = PLATFORMS.filter((p) => mode.platforms[p].state === "connected").length;
  // Only accounts whose numbers are live can be synced (X needs paid reads switched on).
  const syncable = PLATFORMS.flatMap((p) => (mode.platforms[p].liveData ? mode.platforms[p].accounts.map((a) => a.id) : []));

  const summary =
    audience === "visitor"
      ? "These are sample accounts. Sign in to connect the Instagram, Facebook, YouTube and X accounts you manage; each one syncs and can be removed on its own."
      : audience === "setup"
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
          audience === "visitor" ? (
            <DemoBadge reason="Sample accounts. Sign in to connect your own." href={SIGN_IN_TO_CONNECT_HREF} />
          ) : audience === "setup" ? (
            <DemoBadge reason="Demo accounts. Add sign-in, MongoDB and the encryption key to connect your real accounts." href={setupHref()} />
          ) : null
        }
        actions={
          <>
            {audience === "user" ? (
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
            audience={audience}
            setup={
              canSetup
                ? {
                    redirectUri: `${base}/api/connect/${platform}/callback`,
                    env: envPresence(REQUIRED_ENV[platform]),
                    scopes: getAdapter(platform).scopes,
                  }
                : null
            }
            xReadsOn={xReadsOn}
          />
        ))}
      </div>
    </>
  );
}
