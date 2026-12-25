import "server-only";
import { after } from "next/server";
import { existingAccountFrom } from "../auth/account-linking";
import { createEmailToken, type EmailTokenPurpose } from "../auth/email-tokens";
import { appUrl, config, emailSettings } from "../env";
import { saveEmailToken } from "../repositories/auth-tokens";
import type { UserDoc } from "../repositories/users";
import { emailIdempotencyKey, sendEmail, type SendEmailResult } from "./resend";
import {
  existingAccountMessage,
  passwordChangedMessage,
  resetPasswordMessage,
  verifyEmailMessage,
  type EmailContent,
} from "./templates";

/**
 * The account emails, sent through Resend (server/email/resend.ts) with the
 * texts in server/email/templates.ts. Each send carries an idempotency key,
 * so a retry never sends twice. Logs say which email failed and why, never
 * the address, the link or the API key.
 */

type Recipient = Pick<UserDoc, "_id" | "email">;

const RETRY_DELAY_MS = 600;

async function deliver(kind: string, to: string, content: EmailContent, idempotencyKey: string): Promise<SendEmailResult> {
  const settings = emailSettings();
  if (!settings) return { ok: false, error: "not_configured", retryable: false, status: null, message: "Email sending isn't configured" };
  const email = { to, ...content, idempotencyKey };
  let result = await sendEmail(settings, email);
  // One retry for a hiccup (rate limit, 5xx, network). The same key makes it safe: Resend never sends twice.
  if (!result.ok && result.retryable && result.error !== "timeout") {
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    result = await sendEmail(settings, email);
  }
  if (!result.ok) console.error(`[email] ${kind} not sent: ${result.error}: ${result.message}`);
  return result;
}

/** Issues a single-use link for this user (only its hash is stored) and returns the token for the email. */
async function issueLink(user: Recipient, purpose: EmailTokenPurpose): Promise<{ token: string; tokenHash: string }> {
  const issued = createEmailToken(purpose);
  await saveEmailToken(user._id, issued);
  return { token: issued.token, tokenHash: issued.tokenHash };
}

function common() {
  return { baseUrl: appUrl(), supportEmail: config().supportEmail ?? null };
}

/** "Confirm your email": after a password sign-up, or "send again". */
export async function sendVerifyEmail(user: Recipient): Promise<SendEmailResult> {
  const { token, tokenHash } = await issueLink(user, "verify-email");
  return deliver("verify-email", user.email, verifyEmailMessage({ ...common(), token }), emailIdempotencyKey("verify-email", tokenHash));
}

/** "Reset your password": from Forgot password, "send again", or Settings → Set a password. */
export async function sendResetEmail(user: Recipient): Promise<SendEmailResult> {
  const { token, tokenHash } = await issueLink(user, "reset-password");
  return deliver("reset-link", user.email, resetPasswordMessage({ ...common(), token }), emailIdempotencyKey("reset-password", tokenHash));
}

/**
 * "You already have an account": a sign-up with an address that has one.
 * Keyed per user per hour, so repeated sign-ups within the hour send it once.
 */
export async function sendExistingAccountEmail(user: UserDoc, now: Date = new Date()): Promise<SendEmailResult> {
  const { providers, hasPassword, emailVerified } = existingAccountFrom(user);
  const methods = { google: providers.includes("google"), password: hasPassword, emailVerified };
  const hour = Math.floor(now.getTime() / 3_600_000);
  return deliver(
    "existing-account",
    user.email,
    existingAccountMessage({ ...common(), methods }),
    emailIdempotencyKey("existing-account", `${user._id}-${hour}`),
  );
}

/** "Your password was changed": after a reset or a change. */
export async function sendPasswordChangedEmail(user: Recipient, changedAt: Date): Promise<SendEmailResult> {
  return deliver(
    "changed-notice",
    user.email,
    passwordChangedMessage({ ...common(), changedAt }),
    emailIdempotencyKey("password-changed", `${user._id}-${changedAt.getTime()}`),
  );
}

/**
 * Runs an email send after the response has gone out, so how long it takes
 * (and whether one was sent at all) never shows in the answer: sign-up and
 * "forgot password" answer the same whether or not the address has an
 * account. Best effort (Next.js `after`); failures are logged, and the
 * person can use "send again".
 */
export function sendAfterResponse(kind: string, task: () => Promise<unknown>): void {
  after(async () => {
    try {
      await task();
    } catch (err) {
      console.error(`[email] ${kind} failed:`, err instanceof Error ? err.name : "unknown error");
    }
  });
}
