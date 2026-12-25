#!/usr/bin/env node
/**
 * Fails if a tracked file contains something that looks like a real secret, or if an env file
 * other than .env.example is tracked. Run by CI ("No secrets committed") and safe to run locally:
 *   node scripts/check-secrets.mjs
 *
 * Keys belong in Vercel's environment variables, never in the repo (it's public). A line that has
 * to contain a look-alike (a test fixture, a doc example) can opt out with `secret-scan: allow`.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const PATTERNS = [
  ["Razorpay key id", /\brzp_(?:live|test)_[A-Za-z0-9]{14}\b/],
  ["MongoDB URI with a password", /mongodb(?:\+srv)?:\/\/[^\s:@/"'`]+:[^\s@/"'`]+@/],
  ["Google OAuth client secret", /\bGOCSPX-[A-Za-z0-9_-]{20,}/],
  ["Cloudinary URL with a secret", /cloudinary:\/\/\d+:[^\s@"'`]+@/],
  ["Upstash QStash token", /\bQSTASH_(?:TOKEN|CURRENT_SIGNING_KEY|NEXT_SIGNING_KEY)\s*=\s*["']?[A-Za-z0-9_=+/-]{20,}/],
  ["Private key", /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ["Resend API key", /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}\b/],
  ["Secret assigned in code", /\b(?:RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET|AUTH_SECRET|TOKEN_ENCRYPTION_KEY|GOOGLE_CLIENT_SECRET|CRON_SECRET|RESEND_API_KEY)\s*[:=]\s*["'][^"'\s]{12,}["']/],
];

const SKIP = [/^package-lock\.json$/, /\.(?:png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf)$/i];
const ALLOW = "secret-scan: allow";

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const problems = [];

for (const file of files) {
  const base = file.split("/").pop();
  if (/^\.env(?:\..+)?$/.test(base) && base !== ".env.example") {
    problems.push(`${file}: env files must not be committed (only .env.example)`);
    continue;
  }
  if (SKIP.some((re) => re.test(file))) continue;
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue; // deleted in the working tree
  }
  text.split("\n").forEach((line, i) => {
    if (line.includes(ALLOW)) return;
    for (const [what, re] of PATTERNS) {
      if (re.test(line)) problems.push(`${file}:${i + 1}: looks like a ${what}`);
    }
  });
}

if (problems.length) {
  console.error(`Possible secrets in tracked files (${problems.length}):`);
  for (const p of problems) console.error(`  ${p}`);
  console.error("\nMove real values to Vercel's environment variables. For a deliberate look-alike, add `secret-scan: allow` on that line.");
  process.exit(1);
}
console.log(`No secrets found in ${files.length} tracked files.`);
