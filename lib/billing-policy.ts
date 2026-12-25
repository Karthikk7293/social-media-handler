/**
 * The billing facts the public pages quote: pricing, terms, privacy, refunds, contact and the FAQ.
 * Pure data with relative imports, so node:test can load it and client components can use it.
 * Change a figure here and every page that states it follows. Checkout itself is the billing code's job.
 */
import { PLANS, formatPrice, type Currency } from "./pricing.ts";

/** Pro is charged in this currency through Razorpay. Other currencies on /pricing are for reference only. */
export const BILLED_CURRENCY: Currency = "INR";

/** Days after a charge within which to ask for a refund. */
export const REFUND_REQUEST_DAYS = 30;

/** Approved refunds are sent to Razorpay within this many working days of approval. */
export const REFUND_ISSUE_WORKING_DAYS = 7;

/**
 * How long Razorpay says a normal refund takes to reach the original payment method
 * (https://razorpay.com/docs/payments/refunds/). Banks can take longer to show it.
 */
export const RAZORPAY_REFUND_DAYS = "5 to 7 working days";

/** Notice given before a new price applies to an existing subscription. */
export const PRICE_CHANGE_NOTICE_DAYS = 30;

/** How soon support usually replies. Stated as "usually", never promised. */
export const SUPPORT_REPLY_WORKING_DAYS = 3;

/**
 * What people can pay Pro with: the methods Razorpay supports for recurring payments
 * (https://razorpay.com/docs/payments/subscriptions/supported-payment-methods/).
 */
export const PAYMENT_METHODS = "a debit or credit card, UPI AutoPay or net banking (an e-mandate)";

/** Pro's price in the billed currency: per month on the monthly plan, and the yearly total. */
export function proBilledPrices(): { monthly: string; yearlyTotal: string; yearlyPerMonth: string } | null {
  const price = PLANS.find((p) => p.id === "pro")?.price?.[BILLED_CURRENCY];
  if (!price) return null;
  return {
    monthly: formatPrice(price.monthly, BILLED_CURRENCY),
    yearlyTotal: formatPrice(price.yearly * 12, BILLED_CURRENCY),
    yearlyPerMonth: formatPrice(price.yearly, BILLED_CURRENCY),
  };
}

/** "₹1,299 a month, or ₹11,988 a year", or a fallback when Pro has no price. */
export function proPriceSentence(): string {
  const p = proBilledPrices();
  return p ? `${p.monthly} a month, or ${p.yearlyTotal} a year` : "the price shown at checkout";
}
