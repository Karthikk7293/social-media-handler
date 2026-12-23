import "server-only";
import { NotImplementedError, type PlatformAdapter } from "./adapter";

/** PLACEHOLDER: replaced by the real YouTube integration. */
export const youtubeAdapter: PlatformAdapter = {
  platform: "youtube",
  isConfigured: () => false,
  scopes: [],
  usesPkce: false,
  authorizeUrl: () => {
    throw new NotImplementedError("youtube", "Connecting");
  },
  exchangeCode: async () => {
    throw new NotImplementedError("youtube", "Connecting");
  },
  refreshTokens: async () => null,
  fetchDailyMetrics: async () => [],
  fetchTopPosts: async () => [],
  fetchInbox: async () => [],
  reply: async () => {
    throw new NotImplementedError("youtube", "Replying");
  },
  publish: async () => {
    throw new NotImplementedError("youtube", "Publishing");
  },
};
