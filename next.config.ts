import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers.ts";

const dev = process.env.NODE_ENV === "development";
// HSTS and upgrade-insecure-requests only where the site is really served over HTTPS,
// so a local `next start` on http://localhost keeps working.
const https =
  process.env.NODE_ENV === "production" && (process.env.VERCEL === "1" || (process.env.APP_URL ?? "").trim().startsWith("https://"));

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "*.cdninstagram.com" },
      { protocol: "https", hostname: "*.fbcdn.net" },
      { protocol: "https", hostname: "*.ggpht.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "pbs.twimg.com" },
    ],
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders({ dev, https }) }];
  },
};

export default nextConfig;
