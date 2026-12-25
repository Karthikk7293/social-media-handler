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

/**
 * Who is looking at the Accounts page and the pop-up:
 * - "setup": the app isn't configured yet, so everyone gets the demo; the
 *   way forward is adding keys on the Setup page.
 * - "visitor": the app is live and a signed-out visitor chose "Try the demo";
 *   the way forward is signing in (or asking for early access), never OAuth.
 * - "user": a signed-in person with their own workspace.
 */
export type AccountsAudience = "setup" | "visitor" | "user";

export function accountsAudience(mode: Pick<WorkspaceMode, "auth" | "storage">): AccountsAudience {
  if (mode.storage) return "user";
  return mode.auth ? "visitor" : "setup";
}

/** Sign in and come back to the Accounts page. */
export const SIGN_IN_TO_CONNECT_HREF = "/login?next=%2Faccounts";
/** Sign-in is invite-only for now: everyone else asks for early access. */
export const EARLY_ACCESS_HREF = "/signup";

/** The Setup page (admins, or everyone while the app isn't configured), at a platform's card when given. */
export function setupHref(platform?: Platform): string {
  return platform ? `/setup#${platform}` : "/setup";
}

export interface AddAccountFeature {
  label: string;
  /** Only with X's paid reads. */
  paid?: boolean;
}

export type AddAccountAction =
  /** Nothing can be connected from here right now; the pop-up's notice or the row's note says why. */
  | { kind: "disabled"; label: string }
  /** The platform's developer app keys are missing: go to its card on the Setup page (people who can see it only). */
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
  /** One more line when it matters: how to pick another account, why X numbers are still demo, or why connecting is off. */
  note: string | null;
  action: AddAccountAction;
}

export interface AddAccountLink {
  href: string;
  label: string;
}

/** The pop-up's banner while nothing can be connected (both demo audiences). */
export interface AddAccountNotice {
  title: string;
  body: string;
  /** App pages only, never a connect URL. The first is the main way forward. */
  links: AddAccountLink[];
}

export interface AddAccountData {
  audience: AccountsAudience;
  /** Nothing can be connected (a demo audience): same as audience !== "user". */
  demo: boolean;
  /** Real connected accounts across every platform. */
  connected: number;
  /** Shown above the list for the demo audiences, null for a signed-in user. */
  notice: AddAccountNotice | null;
  /** One line under the pop-up's title. */
  description: string;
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

function noticeFor(audience: AccountsAudience): AddAccountNotice | null {
  switch (audience) {
    case "setup":
      return {
        title: "This is the demo workspace, so connecting is off.",
        body: "Add sign-in, MongoDB and the encryption key, then connect your real accounts here.",
        links: [{ href: setupHref(), label: "Add your keys to go live" }],
      };
    case "visitor":
      return {
        title: "You're trying the demo, so connecting is off.",
        body: "Sign in to connect your own accounts. No invite yet? Join early access.",
        links: [
          { href: SIGN_IN_TO_CONNECT_HREF, label: "Sign in" },
          { href: EARLY_ACCESS_HREF, label: "Join early access" },
        ],
      };
    case "user":
      return null;
  }
}

function descriptionFor(audience: AccountsAudience, connected: number): string {
  if (audience === "setup") return "Instagram, Facebook Pages, YouTube and X, several accounts each. Connecting starts once the workspace is live.";
  if (audience === "visitor") return "Instagram, Facebook Pages, YouTube and X, several accounts each. Sign in to connect your own.";
  return connected > 0
    ? `${connected} ${connected === 1 ? "account" : "accounts"} connected. Add as many as you manage; each one syncs and can be removed on its own.`
    : "Connect the Instagram, Facebook Pages, YouTube and X accounts you manage. You can add several per platform.";
}

/**
 * `canSetup`: the viewer may open the Setup page (an admin). Without it, a
 * platform whose app keys are missing shows as not available yet instead of
 * linking to a page they can't open. Only matters for a signed-in user.
 */
export function getAddAccountOptions(
  mode: Pick<WorkspaceMode, "auth" | "storage" | "platforms">,
  opts: { xReadsOn?: boolean; canSetup?: boolean } = {},
): AddAccountData {
  const audience = accountsAudience(mode);
  const demo = audience !== "user";
  const xReadsOn = opts.xReadsOn ?? false;
  const canSetup = opts.canSetup ?? false;

  const options = PLATFORMS.map((platform): AddAccountOption => {
    const pm = mode.platforms[platform];
    const name = PLATFORM_INFO[platform].name;
    // For a demo audience these lists hold nothing real, whatever the state says.
    const accounts = demo ? [] : pm.accounts;

    let action: AddAccountAction;
    let note: string | null = null;
    if (demo) {
      action = { kind: "disabled", label: "Connect" };
    } else if (pm.state === "needs-app-keys") {
      if (canSetup) {
        action = { kind: "keys", label: `Add ${name} keys`, href: setupHref(platform) };
      } else {
        action = { kind: "disabled", label: "Connect" };
        note = `Connecting ${name} isn't available on this app yet.`;
      }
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

  const connected = options.reduce((sum, o) => sum + o.connected, 0);
  return { audience, demo, connected, notice: noticeFor(audience), description: descriptionFor(audience, connected), options };
}
