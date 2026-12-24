/**
 * What the "Add account" pop-up shows for each platform: what you can do
 * there, what it needs, how many accounts are connected, and the one action
 * that fits the platform's state right now.
 *
 * Pure: the app layout builds it on the server from the workspace mode and
 * hands it to the client pop-up as plain, serializable data. Safe for tests.
 */
import { PLATFORM_INFO, PLATFORMS } from "./platforms/meta.ts";
import type { Platform, PlatformState, WorkspaceMode } from "./types.ts";

export interface AddAccountFeature {
  label: string;
  /** Only with X's paid reads. */
  paid?: boolean;
}

export type AddAccountAction =
  /** Demo workspace: nothing can be connected yet. */
  | { kind: "disabled"; label: string }
  /** The platform's developer app keys are missing: go to its card on the Setup page. */
  | { kind: "keys"; label: string; href: string }
  /** Keys are there, no account yet. A full-page navigation: it leaves for the platform's consent screen. */
  | { kind: "connect"; label: string; href: string }
  /** At least one account is connected: add another, or manage the ones there. */
  | { kind: "add"; label: string; href: string; manageHref: string };

export interface AddAccountOption {
  platform: Platform;
  /** "Facebook Pages" rather than "Facebook": what you actually connect. */
  title: string;
  /** The short platform name, for labels like "Add Facebook keys". */
  name: string;
  state: PlatformState;
  features: AddAccountFeature[];
  /** What you need before connecting. */
  requirement: string;
  /** Real connected accounts. */
  connected: number;
  /** Connected accounts whose last request failed. */
  needsAttention: number;
  /** One more line when it matters: how to pick another account, or why X numbers are still demo. */
  note: string | null;
  action: AddAccountAction;
}

export interface AddAccountData {
  /** The whole workspace is demo: nothing can be connected until it's live. */
  demo: boolean;
  /** Real connected accounts across every platform. */
  connected: number;
  /** One per platform, in PLATFORMS order. */
  options: AddAccountOption[];
}

const TITLES: Record<Platform, string> = {
  instagram: "Instagram",
  facebook: "Facebook Pages",
  youtube: "YouTube",
  x: "X",
};

function features(platform: Platform): AddAccountFeature[] {
  switch (platform) {
    case "instagram":
      return [{ label: "Posts" }, { label: "Reels" }, { label: "Stories" }, { label: "Comments and DMs" }, { label: "Analytics" }];
    case "facebook":
      return [{ label: "Posts" }, { label: "Stories" }, { label: "Comments and Messenger" }, { label: "Analytics" }];
    case "youtube":
      return [{ label: "Videos" }, { label: "Shorts" }, { label: "Comments" }, { label: "Analytics" }];
    case "x":
      return [{ label: "Posts" }, { label: "Mentions", paid: true }, { label: "Analytics", paid: true }];
  }
}

function requirement(platform: Platform, xReadsOn: boolean): string {
  switch (platform) {
    case "instagram":
      return "Needs an Instagram professional account (Business or Creator).";
    case "facebook":
      return "Needs a Facebook Page you manage. Every Page you grant is added.";
    case "youtube":
      return "Needs a YouTube channel.";
    case "x":
      return xReadsOn
        ? "X's API is paid per post. Paid reads are on, so mentions and analytics are live."
        : "X's API is paid per post. Mentions and analytics need paid reads switched on.";
  }
}

/** How to add a second account, shown once one is connected. */
const ADD_ANOTHER: Record<Platform, string> = {
  instagram: "Instagram asks which account to use, so you can sign in to another one.",
  facebook: "Facebook lists your Pages again: tick the ones to add.",
  youtube: "Pick the channel or brand account in Google's account chooser.",
  x: "X connects the account signed in on x.com. Switch accounts there first.",
};

export function getAddAccountOptions(
  mode: Pick<WorkspaceMode, "storage" | "platforms">,
  opts: { xReadsOn?: boolean } = {},
): AddAccountData {
  const demo = !mode.storage;
  const xReadsOn = opts.xReadsOn ?? false;

  const options = PLATFORMS.map((platform): AddAccountOption => {
    const pm = mode.platforms[platform];
    const name = PLATFORM_INFO[platform].name;
    // In the demo workspace these lists hold nothing real, whatever the state says.
    const accounts = demo ? [] : pm.accounts;

    let action: AddAccountAction;
    let note: string | null = null;
    if (demo) {
      action = { kind: "disabled", label: "Connect" };
    } else if (pm.state === "needs-app-keys") {
      action = { kind: "keys", label: `Add ${name} keys`, href: `/settings#${platform}` };
    } else if (pm.state === "connected" && accounts.length > 0) {
      action = { kind: "add", label: "Add another", href: `/api/connect/${platform}?add=1`, manageHref: `/accounts#${platform}` };
      note =
        platform === "x" && !pm.liveData
          ? "Posting is live. Mentions and analytics stay on demo data until paid reads are on."
          : ADD_ANOTHER[platform];
    } else {
      action = { kind: "connect", label: "Connect", href: `/api/connect/${platform}` };
    }

    return {
      platform,
      title: TITLES[platform],
      name,
      state: demo ? "demo" : pm.state,
      features: features(platform),
      requirement: requirement(platform, xReadsOn),
      connected: accounts.length,
      needsAttention: accounts.filter((a) => a.status === "error").length,
      note,
      action,
    };
  });

  return { demo, connected: options.reduce((sum, o) => sum + o.connected, 0), options };
}
