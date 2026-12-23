import "server-only";
import { NotImplementedError, type PlatformAdapter } from "./adapter";

/** PLACEHOLDER: replaced by the real Facebook integration. */
export const facebookAdapter: PlatformAdapter = {
  platform: "facebook",
  isConfigured: () => false,
  scopes: [],
  usesPkce: false,
  authorizeUrl: () => {
    throw new NotImplementedError("facebook", "Connecting");
  },
  exchangeCode: async () => {
    throw new NotImplementedError("facebook", "Connecting");
  },
  refreshTokens: async () => null,
  fetchDailyMetrics: async () => [],
  fetchTopPosts: async () => [],
  fetchInbox: async () => [],
  reply: async () => {
    throw new NotImplementedError("facebook", "Replying");
  },
  publish: async () => {
    throw new NotImplementedError("facebook", "Publishing");
  },
};
