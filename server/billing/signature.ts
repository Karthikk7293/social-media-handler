/**
 * Razorpay signature checks. Pure (node:crypto only; secrets are passed in,
 * never read here) so node:test covers every case. Both compare in constant
 * time. https://razorpay.com/docs/payments/subscriptions/integration-guide/
 * and https://razorpay.com/docs/webhooks/validate-test/
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/** HMAC-SHA256 as lowercase hex, the form Razorpay sends. */
const SHA256_HEX = /^[0-9a-f]{64}$/;

export function hmacSha256Hex(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

/**
 * Whether `received` is the expected digest. Anything that isn't 64 hex
 * characters is refused before comparing (its length isn't a secret), so the
 * constant-time compare always sees two 32-byte buffers.
 */
export function signatureMatches(expectedHex: string, received: unknown): boolean {
  if (typeof received !== "string" || !SHA256_HEX.test(received) || !SHA256_HEX.test(expectedHex)) return false;
  return timingSafeEqual(Buffer.from(expectedHex, "hex"), Buffer.from(received, "hex"));
}

/**
 * Checkout's success response for a subscription:
 * HMAC-SHA256(razorpay_payment_id + "|" + subscription_id, key secret).
 * `subscriptionId` must come from our own records, never from the browser.
 */
export function verifySubscriptionPayment(input: {
  paymentId: string;
  subscriptionId: string;
  signature: unknown;
  keySecret: string | undefined;
}): boolean {
  if (!input.keySecret || !input.paymentId || !input.subscriptionId) return false;
  return signatureMatches(hmacSha256Hex(input.keySecret, `${input.paymentId}|${input.subscriptionId}`), input.signature);
}

/**
 * A webhook: X-Razorpay-Signature is HMAC-SHA256 of the raw request body
 * (exactly as received, before any JSON parsing) with the webhook secret.
 */
export function verifyWebhookSignature(rawBody: string, signature: unknown, webhookSecret: string | undefined): boolean {
  if (!webhookSecret) return false;
  return signatureMatches(hmacSha256Hex(webhookSecret, rawBody), signature);
}
