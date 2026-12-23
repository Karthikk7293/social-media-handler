import "server-only";
import { NotImplementedError, type PlatformAdapter } from "./adapter";

/** PLACEHOLDER: replaced by the real X integration. */
export const xAdapter: PlatformAdapter = {
  platform: "x",
  isConfigured: () => false,
  scopes: [],
  usesPkce: false,
  authorizeUrl: () => {
    throw new NotImplementedError("x", "Connecting");
  },
  exchangeCode: async () => {
    throw new NotImplementedError("x", "Connecting");
  },
  refreshTokens: async () => null,
  fetchDailyMetrics: async () => [],
  fetchTopPosts: async () => [],
  fetchInbox: async () => [],
  reply: async () => {
    throw new NotImplementedError("x", "Replying");
  },
  publish: async () => {
    throw new NotImplementedError("x", "Publishing");
  },
};
