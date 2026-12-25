/**
 * The fictional brand the demo workspace manages. Every demo slice
 * (analytics, posts, inbox, accounts) uses these names so the demo reads as
 * one consistent business. Pure.
 *
 * Instagram has two demo accounts (the shop and its workshops account) so the
 * multi-account features have something to show.
 */
import type { AccountId, ConnectedAccountView, Platform } from "../../lib/types.ts";

export const DEMO_BRAND = {
  name: "Lumen & Leaf",
  tagline: "Houseplants and slow living",
};

export interface DemoAccount {
  id: AccountId;
  platform: Platform;
  name: string;
  handle: string;
  /** Rough audience size the demo numbers grow from. */
  baseFollowers: number;
  /** Rough daily views. */
  baseViews: number;
  /** Typical engagements / views. */
  engagementRate: number;
}

function demo(platform: Platform, slug: string, rest: Omit<DemoAccount, "id" | "platform">): DemoAccount {
  return { id: `${platform}:demo-${slug}`, platform, ...rest };
}

export const DEMO_ACCOUNT_LIST: readonly DemoAccount[] = [
  demo("instagram", "lumenandleaf", { name: "Lumen & Leaf", handle: "lumenandleaf", baseFollowers: 18_400, baseViews: 6_200, engagementRate: 0.052 }),
  demo("instagram", "leaflab", { name: "Leaf Lab Workshops", handle: "leaflab.workshops", baseFollowers: 3_150, baseViews: 1_400, engagementRate: 0.067 }),
  demo("facebook", "lumenandleaf", { name: "Lumen & Leaf", handle: "lumenandleaf", baseFollowers: 9_700, baseViews: 2_900, engagementRate: 0.031 }),
  demo("youtube", "lumenandleaf", { name: "Lumen & Leaf", handle: "@lumenandleaf", baseFollowers: 4_300, baseViews: 3_800, engagementRate: 0.044 }),
  demo("x", "lumenandleaf", { name: "Lumen & Leaf", handle: "lumenandleaf", baseFollowers: 2_600, baseViews: 4_100, engagementRate: 0.018 }),
];

/** The main demo account per platform (the first one listed). */
export const DEMO_ACCOUNTS: Record<Platform, DemoAccount> = {
  instagram: DEMO_ACCOUNT_LIST[0],
  facebook: DEMO_ACCOUNT_LIST[2],
  youtube: DEMO_ACCOUNT_LIST[3],
  x: DEMO_ACCOUNT_LIST[4],
};

export function demoAccountsFor(platform: Platform): DemoAccount[] {
  return DEMO_ACCOUNT_LIST.filter((a) => a.platform === platform);
}

export function demoAccountById(id: AccountId): DemoAccount | undefined {
  return DEMO_ACCOUNT_LIST.find((a) => a.id === id);
}

export function toDemoView(account: DemoAccount, now: Date = new Date()): ConnectedAccountView {
  return {
    id: account.id,
    platform: account.platform,
    externalId: account.id.slice(account.platform.length + 1),
    name: account.name,
    handle: account.handle,
    avatarUrl: null,
    connectedAt: new Date(now.getTime() - 120 * 86_400_000).toISOString(),
    lastSyncedAt: new Date(now.getTime() - 3 * 3_600_000).toISOString(),
    status: "active",
    lastError: null,
  };
}

/** Demo account views for a platform (what account pickers show in demo mode). */
export function demoAccountViews(platform: Platform, now: Date = new Date()): ConnectedAccountView[] {
  return demoAccountsFor(platform).map((a) => toDemoView(a, now));
}

/** The main demo account view for a platform. */
export function demoAccountView(platform: Platform, now: Date = new Date()): ConnectedAccountView {
  return toDemoView(DEMO_ACCOUNTS[platform], now);
}
