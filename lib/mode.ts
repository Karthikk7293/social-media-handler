import "server-only";
import { cache } from "react";
import { listConnectedAccounts } from "./accounts";
import { config, flags } from "./env";
import { PLATFORM_INFO, PLATFORMS } from "./platforms/meta";
import type { ConnectedAccountView, Platform, PlatformMode, WorkspaceMode } from "./types";

/**
 * Decides, per request, what is live and what is demo. Every page and
 * service asks this instead of reading env vars itself, so the Demo badges
 * and the data underneath always agree.
 */
export const getWorkspaceMode = cache(async (): Promise<WorkspaceMode> => {
  const storage = flags.storage();
  let accounts: ConnectedAccountView[] = [];
  if (storage) {
    try {
      accounts = await listConnectedAccounts();
    } catch (err) {
      console.error("[mode] could not read connected accounts", err);
    }
  }

  const platforms = Object.fromEntries(
    PLATFORMS.map((p) => [p, platformMode(p, storage, accounts.find((a) => a.platform === p) ?? null)]),
  ) as Record<Platform, PlatformMode>;

  return {
    auth: flags.auth(),
    storage,
    media: flags.media(),
    scheduler: flags.scheduler(),
    platforms,
  };
});

function platformMode(platform: Platform, storage: boolean, account: ConnectedAccountView | null): PlatformMode {
  const name = PLATFORM_INFO[platform].name;
  if (!storage) {
    return {
      platform,
      state: "demo",
      liveData: false,
      livePublishing: false,
      reason: "Demo data. Add sign-in, MongoDB and the encryption key to make the workspace live.",
      account: null,
    };
  }
  if (!flags.platformApp(platform)) {
    return {
      platform,
      state: "needs-app-keys",
      liveData: false,
      livePublishing: false,
      reason: `Demo data. Add the ${name} app keys, then connect your account.`,
      account: null,
    };
  }
  if (!account) {
    return {
      platform,
      state: "not-connected",
      liveData: false,
      livePublishing: false,
      reason: `Demo data. Connect your ${name} account on the Accounts page.`,
      account: null,
    };
  }
  if (platform === "x" && !config().xEnableReads) {
    return {
      platform,
      state: "connected",
      liveData: false,
      livePublishing: true,
      reason: "Demo numbers. Reading from the X API is paid per post read; set X_ENABLE_READS=true to use live X data.",
      account,
    };
  }
  return { platform, state: "connected", liveData: true, livePublishing: true, reason: "", account };
}

/** The workspace is fully demo: nothing is saved and no account is live. */
export function isDemoWorkspace(mode: WorkspaceMode): boolean {
  return !mode.storage;
}
