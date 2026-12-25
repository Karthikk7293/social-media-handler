import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { planOffers, pricingJsonLd, serializeJsonLd } from "../components/marketing/pricing/structured-data.ts";
import { BILLED_CURRENCY, proBilledPrices } from "../lib/billing-policy.ts";
import { PLANS, formatPrice } from "../lib/pricing.ts";

const BASE = "https://example.com";
const IN_STOCK = "https://schema.org/InStock";

describe("pricing structured data", () => {
  test("Pro is billed in rupees", () => {
    assert.equal(BILLED_CURRENCY, "INR");
  });

  test("one Offer for a free plan, two for each paid plan, none for custom pricing", () => {
    const offers = planOffers(BASE);
    const expected = PLANS.reduce((n, p) => {
      if (!p.price) return n;
      const price = p.price[BILLED_CURRENCY];
      return n + (price.monthly === 0 && price.yearly === 0 ? 1 : 2);
    }, 0);
    assert.equal(offers.length, expected);
    assert.ok(offers.every((o) => o.url === `${BASE}/pricing`));
    assert.ok(!offers.some((o) => o.name.startsWith("Enterprise")));
  });

  test("every Offer is in the billed currency, never the reference one", () => {
    const offers = planOffers(BASE);
    assert.ok(offers.every((o) => o.priceCurrency === BILLED_CURRENCY));
    assert.ok(offers.every((o) => !o.priceSpecification || o.priceSpecification.priceCurrency === BILLED_CURRENCY));
    assert.ok(!JSON.stringify(offers).includes("USD"));
  });

  test("Free and Pro are available now, not pre-orders", () => {
    const offers = planOffers(BASE);
    const free = offers.find((o) => o.name === "Free");
    assert.equal(free?.price, 0);
    assert.ok(offers.some((o) => o.name.startsWith("Pro")));
    assert.ok(offers.every((o) => o.availability === IN_STOCK));
    assert.ok(!/PreOrder/.test(JSON.stringify(offers)));
  });

  test("monthly and yearly figures come from lib/pricing", () => {
    const pro = PLANS.find((p) => p.id === "pro");
    assert.ok(pro?.price);
    const offers = planOffers(BASE);
    const monthly = offers.find((o) => o.name === "Pro, billed monthly");
    const yearly = offers.find((o) => o.name === "Pro, billed yearly");
    assert.equal(monthly?.price, pro.price.INR.monthly);
    assert.equal(yearly?.price, pro.price.INR.yearly * 12);
    assert.equal(monthly?.priceSpecification?.billingDuration, "P1M");
    assert.equal(yearly?.priceSpecification?.billingDuration, "P1Y");
  });

  test("the rupee prices quoted on the public pages match the offers", () => {
    const prices = proBilledPrices();
    assert.ok(prices);
    const offers = planOffers(BASE);
    const monthly = offers.find((o) => o.name === "Pro, billed monthly");
    const yearly = offers.find((o) => o.name === "Pro, billed yearly");
    assert.ok(monthly && yearly);
    assert.equal(prices.monthly, formatPrice(monthly.price, BILLED_CURRENCY));
    assert.equal(prices.yearlyTotal, formatPrice(yearly.price, BILLED_CURRENCY));
  });

  test("no ratings or reviews, and the graph links to the site's app entity", () => {
    const data = pricingJsonLd({ base: BASE, siteName: "App", siteDescription: "d", title: "Pricing", description: "d" });
    const json = JSON.stringify(data);
    assert.ok(!/aggregateRating|review/i.test(json));
    const app = data["@graph"].find((n) => n["@type"] === "WebApplication");
    assert.equal(app?.["@id"], `${BASE}/#app`);
  });

  test("serializing escapes < so a string can't close the script tag", () => {
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    assert.ok(!out.includes("<"));
    assert.deepEqual(JSON.parse(out), { name: "</script><script>alert(1)</script>" });
  });
});
