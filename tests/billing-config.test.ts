import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  TOTAL_COUNT,
  availableIntervals,
  intervalForPlanId,
  paymentsReady,
  planIdFor,
  razorpayMode,
  type PaymentsSettings,
} from "../server/billing/config.ts";
import { proPriceOptions } from "../lib/billing.ts";
import { PLANS } from "../lib/pricing.ts";

// Look-alike key ids, too short to be real ones.
const TEST_KEY = "rzp_test_abc123";
const LIVE_KEY = "rzp_live_abc123";

const ready: PaymentsSettings = {
  live: true,
  keyId: TEST_KEY,
  keySecret: "s",
  webhookSecret: "w",
  plans: { monthly: "plan_monthly1", yearly: "plan_yearly01" },
};

describe("payments flag", () => {
  test("on only when the app is live and every key plus a plan id is set", () => {
    assert.equal(paymentsReady(ready), true);
    assert.equal(paymentsReady({ ...ready, live: false }), false, "not live: no workspaces to bill");
    assert.equal(paymentsReady({ ...ready, keyId: undefined }), false);
    assert.equal(paymentsReady({ ...ready, keySecret: undefined }), false);
    assert.equal(paymentsReady({ ...ready, webhookSecret: undefined }), false);
    assert.equal(paymentsReady({ ...ready, plans: {} }), false, "no plan to sell");
  });

  test("a key id that isn't a Razorpay key id keeps payments off", () => {
    assert.equal(paymentsReady({ ...ready, keyId: "abc123" }), false);
    assert.equal(paymentsReady({ ...ready, keyId: "rzp_beta_abc123" }), false);
  });

  test("one plan id is enough", () => {
    assert.equal(paymentsReady({ ...ready, plans: { monthly: "plan_monthly1" } }), true);
    assert.equal(paymentsReady({ ...ready, plans: { yearly: "plan_yearly01" } }), true);
  });
});

describe("test or live keys", () => {
  test("from the key id's prefix", () => {
    assert.equal(razorpayMode(TEST_KEY), "test");
    assert.equal(razorpayMode(LIVE_KEY), "live");
    assert.equal(razorpayMode(undefined), null);
    assert.equal(razorpayMode(""), null);
    assert.equal(razorpayMode("rzp_test_"), null);
    assert.equal(razorpayMode(" rzp_live_abc123"), null);
  });
});

describe("plan selection", () => {
  const both = { monthly: "plan_monthly1", yearly: "plan_yearly01" };

  test("the server picks the plan id for the billing period", () => {
    assert.equal(planIdFor("monthly", both), "plan_monthly1");
    assert.equal(planIdFor("yearly", both), "plan_yearly01");
  });

  test("only the configured periods are offered, monthly first", () => {
    assert.deepEqual(availableIntervals(both), ["monthly", "yearly"]);
    assert.deepEqual(availableIntervals({ yearly: "plan_yearly01" }), ["yearly"]);
    assert.deepEqual(availableIntervals({ monthly: "plan_monthly1" }), ["monthly"]);
    assert.deepEqual(availableIntervals({}), []);
  });

  test("a period without a plan can't be bought", () => {
    assert.equal(planIdFor("yearly", { monthly: "plan_monthly1" }), null);
    assert.equal(planIdFor("monthly", {}), null);
  });

  test("a plan id maps back to its period; others don't", () => {
    assert.equal(intervalForPlanId("plan_yearly01", both), "yearly");
    assert.equal(intervalForPlanId("plan_someone_else", both), null);
    assert.equal(intervalForPlanId(null, both), null);
    assert.equal(intervalForPlanId("plan_yearly01", { monthly: "plan_monthly1" }), null);
  });

  test("subscriptions run for ten years of cycles", () => {
    assert.deepEqual(TOTAL_COUNT, { monthly: 120, yearly: 10 });
  });
});

describe("Pro prices on the Billing page", () => {
  test("come from lib/pricing.ts in INR: monthly, and 12 × the yearly per-month price", () => {
    const inr = PLANS.find((p) => p.id === "pro")?.price?.INR;
    const options = proPriceOptions();
    assert.ok(inr && options);
    assert.equal(options.monthly.amount, inr.monthly);
    assert.equal(options.yearly.amount, inr.yearly * 12);
    assert.match(options.monthly.label, /^₹1,299 a month$/);
    assert.match(options.yearly.label, /^₹11,988 a year$/);
  });

  test("the pricing page's Pro button leads to Billing after sign-up", () => {
    const href = PLANS.find((p) => p.id === "pro")?.cta.href ?? "";
    const url = new URL(href, "https://example.invalid");
    assert.equal(url.pathname, "/signup");
    assert.equal(url.searchParams.get("plan"), "pro");
    assert.equal(url.searchParams.get("next"), "/billing?plan=pro");
  });
});
