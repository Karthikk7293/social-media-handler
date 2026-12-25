/**
 * The security headers every response gets (next.config.ts). Pure, with no
 * imports, so next.config.ts can load it and node:test can test it.
 *
 * The Content-Security-Policy doesn't use nonces: the public pages are
 * static, and a nonce needs every page rendered per request. So scripts are
 * limited to this origin plus inline ones (Next.js streams its data in inline
 * scripts), and everything else is pinned to the hosts the app really uses.
 */

export interface SecurityHeaderOptions {
  /** `next dev`: React needs eval for its error overlay and server stack traces. */
  dev: boolean;
  /** Served over HTTPS (production on Vercel, or APP_URL is https): adds HSTS and upgrade-insecure-requests. */
  https: boolean;
}

export interface Header {
  key: string;
  value: string;
}

/** The Vercel toolbar on preview deployments (comments, feedback). */
const VERCEL_LIVE = "https://vercel.live";

/** Where the browser sends uploads: signed by /api/media/sign, then straight to Cloudinary (components/compose/upload.ts). */
const CLOUDINARY_UPLOAD = "https://api.cloudinary.com";
/** Where uploaded videos play from. Images go through img-src's https:. */
const CLOUDINARY_MEDIA = "https://res.cloudinary.com";

/**
 * Razorpay Checkout on /billing (loaded only when someone clicks Upgrade).
 * Razorpay's own CSP advice is to allow its razorpay.com subdomains; scripts
 * are pinned to the two hosts checkout.js really loads (itself, and its risk
 * check from the CDN). Its payment window is a frame from api.razorpay.com
 * (checkout.razorpay.com on some flows), and it reports to lumberjack.razorpay.com.
 * The CSP applies to the page that was loaded first, and the app navigates
 * without reloads, so these are on every page, not just /billing.
 */
export const RAZORPAY_SCRIPT_HOSTS = ["https://checkout.razorpay.com", "https://cdn.razorpay.com"] as const;
export const RAZORPAY_FRAME_HOSTS = ["https://api.razorpay.com", "https://checkout.razorpay.com"] as const;
export const RAZORPAY_CONNECT_HOSTS = ["https://api.razorpay.com", "https://lumberjack.razorpay.com"] as const;

/**
 * Hosts a sign-in or "connect an account" step can redirect to. Browsers check
 * form-action against every redirect after a form submit, so these must be
 * listed even though the forms themselves post to this origin.
 */
export const OAUTH_FORM_HOSTS = [
  "https://accounts.google.com",
  "https://www.facebook.com",
  "https://www.instagram.com",
  "https://api.instagram.com",
  "https://x.com",
  "https://twitter.com",
] as const;

export function contentSecurityPolicy({ dev, https }: SecurityHeaderOptions): string {
  const directives: [string, ...string[]][] = [
    ["default-src", "'self'"],
    ["script-src", "'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : []), VERCEL_LIVE, ...RAZORPAY_SCRIPT_HOSTS],
    ["style-src", "'self'", "'unsafe-inline'", VERCEL_LIVE],
    ["img-src", "'self'", "data:", "blob:", "https:"],
    ["media-src", "'self'", "blob:", CLOUDINARY_MEDIA],
    ["connect-src", "'self'", CLOUDINARY_UPLOAD, VERCEL_LIVE, "wss://ws-us3.pusher.com", ...RAZORPAY_CONNECT_HOSTS],
    ["font-src", "'self'", "data:", VERCEL_LIVE, "https://assets.vercel.com"],
    ["frame-src", VERCEL_LIVE, ...RAZORPAY_FRAME_HOSTS],
    ["frame-ancestors", "'none'"],
    ["base-uri", "'self'"],
    ["object-src", "'none'"],
    ["form-action", "'self'", ...OAUTH_FORM_HOSTS],
  ];
  const policy = directives.map((d) => d.join(" "));
  if (https) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

export function securityHeaders(options: SecurityHeaderOptions): Header[] {
  const headers: Header[] = [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(options) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
    // Not plain same-origin: that cuts off pop-ups opened by the Razorpay Checkout frame (net banking and
    // card 3-D Secure pages), so payments would hang. This still isolates the app from pages that open it.
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ];
  if (options.https) headers.push({ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" });
  return headers;
}
