/**
 * Static facts about each platform: names, limits, what a post needs.
 * Pure data: safe for client components and tests.
 */
import type { Platform } from "../types.ts";

export const PLATFORMS: readonly Platform[] = ["instagram", "facebook", "youtube", "x"] as const;

export interface PlatformInfo {
  id: Platform;
  name: string;
  /** What the platform calls a follower. */
  followerNoun: string;
  /** What the platform calls a view. */
  viewNoun: string;
  /** Max characters for the post text (caption / description / tweet). */
  textLimit: number;
  /** YouTube title limit; null when the platform has no title. */
  titleLimit: number | null;
  requiresMedia: boolean;
  /** Only video is accepted (YouTube). */
  videoOnly: boolean;
  maxImages: number;
  maxVideos: number;
  /** Where to create the developer app. */
  developerConsoleUrl: string;
  /** Paid API (X): live data costs money per request. */
  paidApi: boolean;
}

export const PLATFORM_INFO: Record<Platform, PlatformInfo> = {
  instagram: {
    id: "instagram",
    name: "Instagram",
    followerNoun: "followers",
    viewNoun: "views",
    textLimit: 2200,
    titleLimit: null,
    requiresMedia: true,
    videoOnly: false,
    maxImages: 10,
    maxVideos: 1,
    developerConsoleUrl: "https://developers.facebook.com/apps/",
    paidApi: false,
  },
  facebook: {
    id: "facebook",
    name: "Facebook",
    followerNoun: "followers",
    viewNoun: "views",
    textLimit: 63206,
    titleLimit: null,
    requiresMedia: false,
    videoOnly: false,
    maxImages: 10,
    maxVideos: 1,
    developerConsoleUrl: "https://developers.facebook.com/apps/",
    paidApi: false,
  },
  youtube: {
    id: "youtube",
    name: "YouTube",
    followerNoun: "subscribers",
    viewNoun: "views",
    textLimit: 5000,
    titleLimit: 100,
    requiresMedia: true,
    videoOnly: true,
    maxImages: 0,
    maxVideos: 1,
    developerConsoleUrl: "https://console.cloud.google.com/apis/credentials",
    paidApi: false,
  },
  x: {
    id: "x",
    name: "X",
    followerNoun: "followers",
    viewNoun: "impressions",
    textLimit: 280,
    titleLimit: null,
    requiresMedia: false,
    videoOnly: false,
    maxImages: 4,
    maxVideos: 0,
    developerConsoleUrl: "https://developer.x.com/en/portal/dashboard",
    paidApi: true,
  },
};

export function isPlatform(value: unknown): value is Platform {
  return typeof value === "string" && (PLATFORMS as readonly string[]).includes(value);
}

const URL_PATTERN = /https?:\/\/[^\s]+/g;

/**
 * Characters a text uses on a platform. X counts every link as 23 characters
 * (t.co wrapping); the others count code points.
 */
export function countChars(platform: Platform, text: string): number {
  if (platform !== "x") return [...text].length;
  let count = 0;
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    count += [...text.slice(last, match.index)].length + 23;
    last = (match.index ?? 0) + match[0].length;
  }
  return count + [...text.slice(last)].length;
}
