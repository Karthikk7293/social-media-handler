import "server-only";
import type { Platform } from "../../lib/types";
import type { PlatformAdapter } from "./adapter";
import { instagramAdapter } from "./instagram";
import { facebookAdapter } from "./facebook";
import { youtubeAdapter } from "./youtube";
import { xAdapter } from "./x";

const ADAPTERS: Record<Platform, PlatformAdapter> = {
  instagram: instagramAdapter,
  facebook: facebookAdapter,
  youtube: youtubeAdapter,
  x: xAdapter,
};

export function getAdapter(platform: Platform): PlatformAdapter {
  return ADAPTERS[platform];
}
