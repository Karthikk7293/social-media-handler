import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { planOffers, pricingJsonLd, serializeJsonLd } from "../components/marketing/pricing/structured-data.ts";
import { PLANS } from "../lib/pricing.ts";

const BASE = "https://example.com";

describe("pricing structured data", () => {
  test("one Offer for a free plan, two for each paid plan, none for custom pricing", () => {
    const offers = planOffers(BASE);
    const expected = PLANS.reduce((n, p) => {
      if (!p.price) return n;
      return n + (p.price.USD.monthly === 0 && p.price.USD.yearly === 0 ? 1 : 2);
    }, 0);
    assert.equal(offers.length, expected);
    assert.ok(offers.every((o) => o.priceCurrency === "USD" && o.url === `${BASE}/pricing`));
    assert.ok(!offers.some((o) => o.name.startsWith("Enterprise")));
  });

  test("monthly and yearly figures come from lib/pricing", () => {
    const pro = PLANS.find((p) => p.id === "pro");
    assert.ok(pro?.price);
    const offers = planOffers(BASE);
    const monthly = offers.find((o) => o.name === "Pro, billed monthly");
    const yearly = offers.find((o) => o.name === "Pro, billed yearly");
    assert.equal(monthly?.price, pro.price.USD.monthly);
    assert.equal(yearly?.price, pro.price.USD.yearly * 12);
    assert.equal(monthly?.priceSpecification?.billingDuration, "P1M");
    assert.equal(yearly?.priceSpecification?.billingDuration, "P1Y");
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
