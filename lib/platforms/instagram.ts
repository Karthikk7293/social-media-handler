import "server-only";
import { NotImplementedError, type PlatformAdapter } from "./adapter";

/** PLACEHOLDER: replaced by the real Instagram integration. */
export const instagramAdapter: PlatformAdapter = {
  platform: "instagram",
  isConfigured: () => false,
  scopes: [],
  usesPkce: false,
  authorizeUrl: () => {
    throw new NotImplementedError("instagram", "Connecting");
  },
  exchangeCode: async () => {
    throw new NotImplementedError("instagram", "Connecting");
  },
  refreshTokens: async () => null,
  fetchDailyMetrics: async () => [],
  fetchTopPosts: async () => [],
  fetchInbox: async () => [],
  reply: async () => {
    throw new NotImplementedError("instagram", "Replying");
  },
  publish: async () => {
    throw new NotImplementedError("instagram", "Publishing");
  },
};
