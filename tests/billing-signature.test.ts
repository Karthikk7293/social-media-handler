import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, test } from "node:test";
import { signatureMatches, verifySubscriptionPayment, verifyWebhookSignature } from "../server/billing/signature.ts";

/** What Razorpay computes: HMAC-SHA256, lowercase hex. */
const hmac = (secret: string, message: string) => createHmac("sha256", secret).update(message).digest("hex");

/** Flips one hex digit, keeping the length. */
function tamper(hex: string): string {
  const last = hex.at(-1) === "0" ? "1" : "0";
  return hex.slice(0, -1) + last;
}

describe("Checkout payment signature (subscriptions)", () => {
  const keySecret = "key-secret-for-tests";
  const paymentId = "pay_29QQoUBi66xm2f";
  const subscriptionId = "sub_00000000000001";
  const good = hmac(keySecret, `${paymentId}|${subscriptionId}`);

  test("accepts HMAC-SHA256 of payment_id|subscription_id with the key secret", () => {
    assert.equal(verifySubscriptionPayment({ paymentId, subscriptionId, signature: good, keySecret }), true);
  });

  test("refuses a tampered or wrong signature", () => {
    assert.equal(verifySubscriptionPayment({ paymentId, subscriptionId, signature: tamper(good), keySecret }), false);
    assert.equal(verifySubscriptionPayment({ paymentId, subscriptionId, signature: hmac("another-secret", `${paymentId}|${subscriptionId}`), keySecret }), false);
  });

  test("is bound to the subscription on record: the same signature fails for another one", () => {
    assert.equal(verifySubscriptionPayment({ paymentId, subscriptionId: "sub_00000000000002", signature: good, keySecret }), false);
    assert.equal(verifySubscriptionPayment({ paymentId: "pay_29QQoUBi66xm2g", subscriptionId, signature: good, keySecret }), false);
  });

  test("uses the documented order and separator", () => {
    const reversed = hmac(keySecret, `${subscriptionId}|${paymentId}`);
    const noPipe = hmac(keySecret, `${paymentId}${subscriptionId}`);
    assert.equal(verifySubscriptionPayment({ paymentId, subscriptionId, signature: reversed, keySecret }), false);
    assert.equal(verifySubscriptionPayment({ paymentId, subscriptionId, signature: noPipe, keySecret }), false);
  });

  test("refuses wrong lengths, non-hex and missing values without throwing", () => {
    for (const signature of [good.slice(0, -2), `${good}00`, "", "zz".repeat(32), good.toUpperCase(), null, undefined, 42, { good }]) {
      assert.equal(verifySubscriptionPayment({ paymentId, subscriptionId, signature, keySecret }), false, String(signature));
    }
    assert.equal(verifySubscriptionPayment({ paymentId, subscriptionId, signature: good, keySecret: undefined }), false);
    assert.equal(verifySubscriptionPayment({ paymentId, subscriptionId, signature: good, keySecret: "" }), false);
    assert.equal(verifySubscriptionPayment({ paymentId: "", subscriptionId, signature: good, keySecret }), false);
  });
});

describe("webhook signature", () => {
  const secret = "webhook-secret-for-tests";
  const body = JSON.stringify({ entity: "event", event: "subscription.activated", created_at: 1767225600, payload: {} });
  const good = hmac(secret, body);

  test("accepts HMAC-SHA256 of the raw body with the webhook secret", () => {
    assert.equal(verifyWebhookSignature(body, good, secret), true);
  });

  test("refuses a tampered body, even one that parses to the same JSON", () => {
    assert.equal(verifyWebhookSignature(body.replace("activated", "cancelled"), good, secret), false);
    assert.equal(verifyWebhookSignature(JSON.stringify(JSON.parse(body), null, 2), good, secret), false, "re-serialised JSON isn't the raw body");
    assert.equal(verifyWebhookSignature(`${body} `, good, secret), false);
  });

  test("refuses a tampered signature, another secret, and a missing secret", () => {
    assert.equal(verifyWebhookSignature(body, tamper(good), secret), false);
    assert.equal(verifyWebhookSignature(body, hmac("other-secret", body), secret), false);
    assert.equal(verifyWebhookSignature(body, good, undefined), false);
    assert.equal(verifyWebhookSignature(body, good, ""), false);
  });

  test("refuses wrong lengths and junk without throwing", () => {
    for (const signature of [good.slice(1), `${good}a`, "", "not-a-signature", null, undefined]) {
      assert.equal(verifyWebhookSignature(body, signature, secret), false, String(signature));
    }
  });

  test("signatureMatches never throws on unequal lengths (timingSafeEqual would)", () => {
    assert.doesNotThrow(() => signatureMatches(good, "ab"));
    assert.equal(signatureMatches("abc", good), false, "a malformed expected digest never matches");
  });
});
