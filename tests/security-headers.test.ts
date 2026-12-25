import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  OAUTH_FORM_HOSTS,
  RAZORPAY_CONNECT_HOSTS,
  RAZORPAY_FRAME_HOSTS,
  RAZORPAY_SCRIPT_HOSTS,
  contentSecurityPolicy,
  securityHeaders,
} from "../lib/security-headers.ts";
import { RAZORPAY_CHECKOUT_SCRIPT } from "../lib/billing.ts";

/** "a b c; d e" → { a: ["b", "c"], d: ["e"] } */
function parse(policy: string): Record<string, string[]> {
  return Object.fromEntries(
    policy.split(";").map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name, values];
    }),
  );
}

const prod = { dev: false, https: true };
const dev = { dev: true, https: false };

describe("content security policy", () => {
  test("locks down framing, plugins, base and default sources", () => {
    const csp = parse(contentSecurityPolicy(prod));
    assert.deepEqual(csp["default-src"], ["'self'"]);
    assert.deepEqual(csp["frame-ancestors"], ["'none'"]);
    assert.deepEqual(csp["object-src"], ["'none'"]);
    assert.deepEqual(csp["base-uri"], ["'self'"]);
  });

  test("scripts: this origin and inline (Next.js streams data inline); eval only in development", () => {
    const p = parse(contentSecurityPolicy(prod))["script-src"];
    assert.ok(p.includes("'self'") && p.includes("'unsafe-inline'"));
    assert.ok(!p.includes("'unsafe-eval'"));
    assert.ok(parse(contentSecurityPolicy(dev))["script-src"].includes("'unsafe-eval'"));
    assert.ok(!p.some((s) => s === "*" || s === "https:"), "no wildcard script hosts");
  });

  test("allows what the app loads: uploads to Cloudinary, videos from Cloudinary, any https image", () => {
    const csp = parse(contentSecurityPolicy(prod));
    assert.ok(csp["connect-src"].includes("https://api.cloudinary.com"));
    assert.ok(csp["media-src"].includes("https://res.cloudinary.com"));
    assert.ok(csp["media-src"].includes("blob:"), "local previews before upload");
    assert.ok(csp["img-src"].includes("https:") && csp["img-src"].includes("blob:") && csp["img-src"].includes("data:"));
  });

  test("allows Razorpay Checkout: its script, its payment frame and its calls, by host", () => {
    const csp = parse(contentSecurityPolicy(prod));
    assert.ok(csp["script-src"].includes(new URL(RAZORPAY_CHECKOUT_SCRIPT).origin), "the checkout.js the Billing page loads");
    for (const host of RAZORPAY_SCRIPT_HOSTS) assert.ok(csp["script-src"].includes(host));
    for (const host of RAZORPAY_FRAME_HOSTS) assert.ok(csp["frame-src"].includes(host));
    for (const host of RAZORPAY_CONNECT_HOSTS) assert.ok(csp["connect-src"].includes(host));
    assert.ok(csp["frame-src"].includes("https://api.razorpay.com"), "Checkout's payment window");
    assert.ok(csp["connect-src"].includes("https://api.razorpay.com"));
    for (const host of [...RAZORPAY_SCRIPT_HOSTS, ...RAZORPAY_FRAME_HOSTS, ...RAZORPAY_CONNECT_HOSTS]) {
      assert.match(host, /^https:\/\/[a-z-]+\.razorpay\.com$/, "exact Razorpay hosts, no wildcards");
    }
  });

  test("Razorpay isn't allowed where it isn't needed", () => {
    const csp = parse(contentSecurityPolicy(prod));
    assert.ok(!csp["default-src"].some((s) => s.includes("razorpay")));
    assert.ok(!csp["form-action"].some((s) => s.includes("razorpay")), "Checkout runs in its frame; no form posts to Razorpay");
    assert.deepEqual(csp["frame-ancestors"], ["'none'"]);
  });

  test("form-action allows this origin and the sign-in/connect redirects only", () => {
    const p = parse(contentSecurityPolicy(prod))["form-action"];
    assert.deepEqual(p, ["'self'", ...OAUTH_FORM_HOSTS]);
    for (const host of p.slice(1)) assert.match(host, /^https:\/\/[a-z.]+$/);
  });

  test("upgrade-insecure-requests only over HTTPS", () => {
    assert.ok(contentSecurityPolicy(prod).includes("upgrade-insecure-requests"));
    assert.ok(!contentSecurityPolicy({ dev: false, https: false }).includes("upgrade-insecure-requests"));
  });

  test("is a single header line with no empty directives", () => {
    const policy = contentSecurityPolicy(prod);
    assert.ok(!/[\n\r]/.test(policy));
    for (const part of policy.split(";")) assert.ok(part.trim().length > 0);
  });
});

describe("security headers", () => {
  const byKey = (opts: { dev: boolean; https: boolean }) => Object.fromEntries(securityHeaders(opts).map((h) => [h.key, h.value]));

  test("sets the fixed headers everywhere", () => {
    const h = byKey(dev);
    assert.equal(h["X-Content-Type-Options"], "nosniff");
    assert.equal(h["Referrer-Policy"], "strict-origin-when-cross-origin");
    assert.equal(h["X-Frame-Options"], "DENY");
    // same-origin would cut off the pop-ups Razorpay Checkout opens for net banking and 3-D Secure.
    assert.equal(h["Cross-Origin-Opener-Policy"], "same-origin-allow-popups");
    for (const feature of ["camera", "microphone", "geolocation", "browsing-topics"]) {
      assert.match(h["Permissions-Policy"], new RegExp(`${feature}=\\(\\)`));
    }
    assert.ok(h["Content-Security-Policy"]);
  });

  test("HSTS only over HTTPS", () => {
    assert.equal(byKey(prod)["Strict-Transport-Security"], "max-age=63072000; includeSubDomains");
    assert.equal(byKey(dev)["Strict-Transport-Security"], undefined);
  });

  test("header names are unique", () => {
    const keys = securityHeaders(prod).map((h) => h.key);
    assert.equal(new Set(keys).size, keys.length);
  });
});
