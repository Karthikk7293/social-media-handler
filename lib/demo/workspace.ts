/**
 * The fictional brand the demo workspace manages. Every demo slice
 * (analytics, posts, inbox, accounts) uses these names so the demo reads as
 * one consistent business. Pure.
 */
import type { ConnectedAccountView, Platform } from "../types.ts";

export const DEMO_BRAND = {
  name: "Lumen & Leaf",
  tagline: "Houseplants and slow living",
};

interface DemoAccount {
  name: string;
  handle: string;
  /** Rough audience size the demo numbers grow from. */
  baseFollowers: number;
  /** Rough daily views. */
  baseViews: number;
  /** Typical engagements / views. */
  engagementRate: number;
}

export const DEMO_ACCOUNTS: Record<Platform, DemoAccount> = {
  instagram: { name: "Lumen & Leaf", handle: "lumenandleaf", baseFollowers: 18_400, baseViews: 6_200, engagementRate: 0.052 },
  facebook: { name: "Lumen & Leaf", handle: "lumenandleaf", baseFollowers: 9_700, baseViews: 2_900, engagementRate: 0.031 },
  youtube: { name: "Lumen & Leaf", handle: "@lumenandleaf", baseFollowers: 4_300, baseViews: 3_800, engagementRate: 0.044 },
  x: { name: "Lumen & Leaf", handle: "lumenandleaf", baseFollowers: 2_600, baseViews: 4_100, engagementRate: 0.018 },
};

export function demoAccountView(platform: Platform, now: Date = new Date()): ConnectedAccountView {
  const account = DEMO_ACCOUNTS[platform];
  const connected = new Date(now.getTime() - 120 * 86_400_000).toISOString();
  return {
    platform,
    externalId: `demo-${platform}`,
    name: account.name,
    handle: account.handle,
    avatarUrl: null,
    connectedAt: connected,
    lastSyncedAt: new Date(now.getTime() - 3 * 3_600_000).toISOString(),
    status: "active",
    lastError: null,
  };
}
