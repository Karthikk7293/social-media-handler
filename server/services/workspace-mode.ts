import "server-only";
import { cache } from "react";
import { getViewer, scopeOf } from "../auth/viewer";
import { listConnectedAccounts } from "../repositories/accounts";
import { demoAccountViews } from "../demo/workspace";
import { config, flags } from "../env";
import { PLATFORM_INFO, PLATFORMS } from "../../lib/platforms/meta";
import type { AccountId, ConnectedAccountView, Platform, PlatformMode, WorkspaceMode } from "../../lib/types";

/**
 * Decides, per request, what is live and what is demo for the current
 * viewer. Every page and service asks this instead of reading env vars
 * itself, so the Demo badges and the data underneath always agree.
 *
 * `storage` is true only for a signed-in user: their own workspace is saved
 * for real. A demo viewer (the app isn't set up yet, or a visitor trying the
 * demo) gets sample data everywhere, even when the app is live.
 *
 * A platform is live once at least one real account is connected; every
 * connected account of that platform is then live. Until then the platform
 * shows its demo accounts.
 */
export const getWorkspaceMode = cache(async (): Promise<WorkspaceMode> => {
  const viewer = await getViewer();
  const storage = viewer?.kind === "user";
  const isAdmin = viewer?.kind === "user" && viewer.role === "admin";
  let accounts: ConnectedAccountView[] = [];
  if (viewer?.kind === "user") {
    try {
      accounts = await listConnectedAccounts(scopeOf(viewer));
    } catch (err) {
      console.error("[mode] could not read connected accounts", err);
    }
  }

  const platforms = Object.fromEntries(
    PLATFORMS.map((p) => [p, platformMode(p, storage, accounts.filter((a) => a.platform === p), isAdmin)]),
  ) as Record<Platform, PlatformMode>;

  return {
    auth: flags.live(),
    storage,
    media: flags.media(),
    scheduler: flags.scheduler(),
    platforms,
    accounts,
  };
});

function platformMode(platform: Platform, storage: boolean, accounts: ConnectedAccountView[], isAdmin: boolean): PlatformMode {
  const name = PLATFORM_INFO[platform].name;
  const demo = (reason: string, state: PlatformMode["state"]): PlatformMode => ({
    platform,
    state,
    liveData: false,
    livePublishing: false,
    reason,
    accounts: [],
    displayAccounts: demoAccountViews(platform),
  });

  if (!storage) {
    return demo(
      flags.live()
        ? "Sample data. Sign in to connect your own accounts."
        : "Demo data. Add sign-in, MongoDB and the encryption key to make the workspace live.",
      "demo",
    );
  }
  if (!flags.platformApp(platform)) {
    // Only admins can add keys (Setup is admin-only), so members get a plain explanation instead of a task.
    return demo(
      isAdmin ? `Demo data. Add the ${name} app keys on the Setup page, then connect an account.` : `Demo data. ${name} isn't available on this server yet.`,
      "needs-app-keys",
    );
  }
  if (accounts.length === 0) return demo(`Demo data. Connect a ${name} account on the Accounts page.`, "not-connected");

  if (platform === "x" && !config().xEnableReads) {
    return {
      platform,
      state: "connected",
      liveData: false,
      livePublishing: true,
      reason: "Demo numbers. Reading from the X API is paid per post read; set X_ENABLE_READS=true to use live X data.",
      accounts,
      // Posting goes to the real accounts; analytics/inbox stay on demo data.
      displayAccounts: accounts,
    };
  }
  return { platform, state: "connected", liveData: true, livePublishing: true, reason: "", accounts, displayAccounts: accounts };
}

/** The workspace is fully demo: nothing is saved and no account is live. */
export function isDemoWorkspace(mode: WorkspaceMode): boolean {
  return !mode.storage;
}

/** Every account the UI should list right now (real where live, demo elsewhere), in platform order. */
export function displayAccounts(mode: WorkspaceMode): ConnectedAccountView[] {
  return PLATFORMS.flatMap((p) => mode.platforms[p].displayAccounts);
}

/** Looks up an account the UI may act on (real or demo) by id. */
export function findDisplayAccount(mode: WorkspaceMode, accountId: AccountId): ConnectedAccountView | null {
  return displayAccounts(mode).find((a) => a.id === accountId) ?? null;
}
