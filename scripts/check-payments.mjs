#!/usr/bin/env node
/**
 * Static checks for the payment and access rules that unit tests can't see, because they're about
 * how files are wired together. Run by CI ("Payments and security"); safe to run locally:
 *   node scripts/check-payments.mjs
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const problems = [];
const read = (file) => readFileSync(file, "utf8");
const fail = (msg) => problems.push(msg);

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(?:ts|tsx)$/.test(name)) out.push(path);
  }
  return out;
}

const source = [...walk("app"), ...walk("components"), ...walk("lib"), ...walk("server"), "proxy.ts"].filter(existsSync);

// 1. Payment secrets are read in one place only (server/env.ts), never in pages or components.
const SECRET_ENV = /process\.env\.(RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET)\b|process\.env\[["'](RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET)["']\]/;
for (const file of source) {
  if (file === join("server", "env.ts") || file === join("server", "auth", "requirements.ts")) continue;
  if (SECRET_ENV.test(read(file))) fail(`${file}: reads a Razorpay secret directly; read it through server/env.ts`);
}

// 2. Client components never import server code (where secrets and the database live).
for (const file of source) {
  const text = read(file);
  if (!/^\s*["']use client["']/.test(text)) continue;
  if (/from\s+["'](?:@\/server\/|\.\.?\/(?:\.\.\/)*server\/)/.test(text)) fail(`${file}: a client component imports from server/`);
  if (/RAZORPAY_(?:KEY_SECRET|WEBHOOK_SECRET)/.test(text)) fail(`${file}: a client component mentions a Razorpay secret`);
}

// 3. Every server action file is a server module and checks who is calling. The only exception is a
//    file marked `@public-actions` (sign-up, sign-in, password reset: called by signed-out visitors),
//    which must rate-limit instead.
for (const file of walk(join("app", "actions"))) {
  const text = read(file);
  if (!/^\s*["']use server["']/.test(text)) fail(`${file}: server action file without "use server" at the top`);
  if (/@public-actions\b/.test(text)) {
    if (!/\bhitThrottle\(|\bthrottle[A-Z]\w*\(/.test(text)) fail(`${file}: public actions must be rate-limited (hitThrottle)`);
  } else if (!/\b(?:authorize|requireUser|getViewer)\(/.test(text)) {
    fail(`${file}: no authorize()/requireUser()/getViewer() call (mark signed-out actions @public-actions and rate-limit them)`);
  }
}

// 3b. Passwords are only ever hashed with the password module, never stored or logged as given.
for (const file of source) {
  const text = read(file);
  if (/passwordHash\s*:\s*(?:password|input\.password|data\.password|values\.password)\b/.test(text)) fail(`${file}: stores a password without hashing it`);
  if (/console\.\w+\([^)]*password/i.test(text)) fail(`${file}: logs something about a password`);
}

// 4. The Razorpay webhook verifies the signature on the raw body before trusting anything.
const webhook = join("app", "api", "billing", "webhook", "route.ts");
if (existsSync(webhook)) {
  const text = read(webhook);
  if (!/request\.text\(\)|req\.text\(\)/.test(text)) fail(`${webhook}: must read the raw body (request.text()) to verify the signature`);
  if (!/x-razorpay-signature/i.test(text)) fail(`${webhook}: must read the X-Razorpay-Signature header`);
  if (/request\.json\(\)|req\.json\(\)/.test(text)) fail(`${webhook}: parses JSON before verifying; verify the raw body first`);
}

// 5. Signatures are compared in constant time.
for (const file of source.filter((f) => /billing|razorpay|payment/i.test(f))) {
  const text = read(file);
  if (/createHmac\(/.test(text) && !/timingSafeEqual/.test(text)) fail(`${file}: computes an HMAC but never uses timingSafeEqual to compare it`);
}

// 6. The webhook and other API routes stay outside the page gate and the canonical-host redirect.
const proxy = read("proxy.ts");
if (/["']\/api\//.test(proxy.slice(proxy.indexOf("matcher")))) fail("proxy.ts: the matcher must not include /api/ routes (webhooks would be redirected)");

// 7. Razorpay Checkout is allowed by the Content-Security-Policy once payments exist.
if (existsSync(webhook) && !/checkout\.razorpay\.com/.test(read(join("lib", "security-headers.ts")))) {
  fail("lib/security-headers.ts: the CSP must allow https://checkout.razorpay.com for Checkout");
}

if (problems.length) {
  console.error(`Payment and security checks failed (${problems.length}):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log("Payment and security checks passed.");
