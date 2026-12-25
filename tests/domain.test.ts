import assert from "node:assert/strict";
import { test } from "node:test";
import { PRODUCTION_ORIGIN, canonicalHostRedirects, hostPattern, publicOrigin } from "../lib/domain.ts";

test("publicOrigin: the custom domain in production, localhost in dev", () => {
  assert.equal(PRODUCTION_ORIGIN, "https://social.karthiq.in");
  assert.equal(publicOrigin({ NODE_ENV: "production" }), "https://social.karthiq.in");
  assert.equal(publicOrigin({ NODE_ENV: "development" }), "http://localhost:3000");
  assert.equal(publicOrigin({}), "http://localhost:3000");
});

test("publicOrigin: APP_URL wins, trimmed and without trailing slashes", () => {
  assert.equal(publicOrigin({ NODE_ENV: "production", APP_URL: " https://example.com// " }), "https://example.com");
  assert.equal(publicOrigin({ NODE_ENV: "development", APP_URL: "http://localhost:4000" }), "http://localhost:4000");
  // A blank value falls back to the default.
  assert.equal(publicOrigin({ NODE_ENV: "production", APP_URL: "   " }), "https://social.karthiq.in");
});

test("publicOrigin ignores the vercel.app production URL", () => {
  assert.equal(
    publicOrigin({ NODE_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "social-media-handler.vercel.app" }),
    "https://social.karthiq.in",
  );
});

test("hostPattern escapes dots so Next's ^…$ match is exact", () => {
  const pattern = hostPattern("https://social.karthiq.in");
  assert.equal(pattern, "social\\.karthiq\\.in");
  // Next.js builds new RegExp(`^${value}$`) and tests the lowercased host without its port.
  const re = new RegExp(`^${pattern}$`);
  assert.ok(re.test("social.karthiq.in"));
  assert.ok(!re.test("socialxkarthiq.in"));
  assert.ok(!re.test("social.karthiq.in.evil.com"));
  assert.ok(!re.test("social-media-handler.vercel.app"));
});

test("canonicalHostRedirects: only production deployments redirect", () => {
  assert.deepEqual(canonicalHostRedirects({ NODE_ENV: "production" }), []);
  assert.deepEqual(canonicalHostRedirects({ NODE_ENV: "production", VERCEL_ENV: "preview" }), []);
  assert.deepEqual(canonicalHostRedirects({ NODE_ENV: "development", VERCEL_ENV: "development" }), []);
});

test("canonicalHostRedirects: other hosts move permanently to the custom domain, /api/ excluded", () => {
  const [rule, ...rest] = canonicalHostRedirects({ NODE_ENV: "production", VERCEL_ENV: "production" });
  assert.equal(rest.length, 0);
  assert.equal(rule.permanent, true);
  assert.deepEqual(rule.missing, [{ type: "host", value: "social\\.karthiq\\.in" }]);
  assert.equal(rule.destination, "https://social.karthiq.in/:path");

  // The source's custom pattern, as path-to-regexp anchors it after "/".
  const inner = rule.source.match(/^\/:path\((.*)\)$/)?.[1];
  assert.ok(inner, "source has the /:path(<pattern>) shape");
  const matches = (path: string) => new RegExp(`^/(?:${inner})$`).test(path);
  for (const path of ["/", "/pricing", "/faq", "/sitemap.xml", "/robots.txt", "/apis", "/api-docs", "/dashboard"]) {
    assert.ok(matches(path), `${path} redirects`);
  }
  for (const path of ["/api", "/api/", "/api/cron/daily", "/api/auth/google/callback", "/api/qstash/publish"]) {
    assert.ok(!matches(path), `${path} stays put`);
  }
});

test("canonicalHostRedirects follows APP_URL", () => {
  const [rule] = canonicalHostRedirects({ VERCEL_ENV: "production", NODE_ENV: "production", APP_URL: "https://new.example.com/" });
  assert.deepEqual(rule.missing, [{ type: "host", value: "new\\.example\\.com" }]);
  assert.equal(rule.destination, "https://new.example.com/:path");
});
