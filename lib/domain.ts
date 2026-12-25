/**
 * Where the app lives on the web. Pure (no imports) so next.config.ts,
 * server code and tests all use the same answer.
 *
 * Search engines should only ever see one address. Canonical links, the
 * sitemap, robots.txt, structured data, OAuth redirect URIs and QStash
 * callbacks all use publicOrigin(), and production requests that arrive on
 * any other host (the *.vercel.app aliases) are sent here permanently.
 */

export const PRODUCTION_ORIGIN = "https://social.karthiq.in";

type Env = Record<string, string | undefined>;

/**
 * APP_URL when it's set (e.g. a different domain, or http://localhost:3000
 * for local OAuth testing); otherwise the custom domain for production
 * builds and localhost for `next dev`.
 */
export function publicOrigin(env: Env): string {
  const explicit = env.APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  return env.NODE_ENV === "production" ? PRODUCTION_ORIGIN : "http://localhost:3000";
}

/** A host as a pattern for next.config's `has`/`missing` (Next adds the ^…$ anchors itself). */
export function hostPattern(origin: string): string {
  return new URL(origin).hostname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface CanonicalRedirect {
  source: string;
  missing: { type: "host"; value: string }[];
  destination: string;
  permanent: true;
}

/**
 * A production deployment answers on several hosts: the custom domain,
 * project.vercel.app, the team alias and the git-branch alias. Every page on
 * a host other than the canonical one moves permanently (308) to the same
 * path there, so Google indexes one address.
 *
 * /api/ is left alone: the Vercel cron, the QStash webhook and OAuth
 * callbacks must answer on whatever host they were called on. Preview
 * deployments aren't redirected (they're private and not indexed).
 */
export function canonicalHostRedirects(env: Env): CanonicalRedirect[] {
  if (env.VERCEL_ENV !== "production") return [];
  const origin = publicOrigin(env);
  return [
    {
      source: "/:path((?!api(?:/|$)).*)",
      missing: [{ type: "host", value: hostPattern(origin) }],
      destination: `${origin}/:path`,
      permanent: true,
    },
  ];
}
