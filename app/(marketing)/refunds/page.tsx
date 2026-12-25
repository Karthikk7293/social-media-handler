import Link from "next/link";
import { ContactLink } from "@/components/marketing/legal/contact";
import { LegalDocument, type LegalSection } from "@/components/marketing/legal/legal-document";
import { publicPageMetadata } from "@/components/marketing/legal/page-metadata";
import {
  PAYMENT_METHODS,
  PRICE_CHANGE_NOTICE_DAYS,
  RAZORPAY_REFUND_DAYS,
  REFUND_ISSUE_WORKING_DAYS,
  REFUND_REQUEST_DAYS,
  proPriceSentence,
} from "@/lib/billing-policy";
import { SITE_NAME, legalInfo } from "@/lib/site";

export const metadata = publicPageMetadata({
  title: "Cancellation & refund policy",
  description: `How to cancel ${SITE_NAME} Pro, when refunds are given, how to ask for one and how long it takes, failed renewals, price changes, taxes and delivery.`,
  path: "/refunds",
});

export default function RefundsPage() {
  const info = legalInfo();
  const { operator } = info;

  const sections: LegalSection[] = [
    {
      id: "plans",
      title: "What is paid for",
      body: (
        <>
          <p>
            <strong>Free</strong> costs nothing and needs no card. <strong>Pro</strong> is a subscription billed in Indian
            rupees through Razorpay: {proPriceSentence()}, paid in advance. It renews automatically at the end of each period
            until it is cancelled. You pay with {PAYMENT_METHODS} in Razorpay Checkout.
          </p>
          <p>
            <strong>Enterprise</strong> is priced in a separate written agreement. Where that agreement says something different
            about cancelling or refunds, it applies instead of this policy.
          </p>
        </>
      ),
    },
    {
      id: "cancel",
      title: "How to cancel",
      body: (
        <>
          <ol className="legal-note">
            <li>
              Sign in and open <Link href="/billing">Billing</Link>.
            </li>
            <li>Cancel the subscription, then confirm.</li>
          </ol>
          <p>
            You can cancel at any time. Cancelling stops every future renewal. Pro stays on until the end of the period already
            paid for, and the Billing page shows that date. After it, the workspace moves to Free. Nothing in your workspace is
            deleted when Pro ends.
          </p>
          <p>
            If you can&apos;t sign in, <ContactLink info={info} to="support" /> from the email address of the workspace, and
            the subscription will be cancelled for you.
          </p>
          <p>
            Deleting your account (Settings → Delete my account and data) cancels the subscription straight away and ends Pro
            with it, and the rest of the period isn&apos;t refunded. To stop paying but keep Pro until the period ends, cancel on
            the Billing page instead.
          </p>
        </>
      ),
    },
    {
      id: "partial",
      title: "Unused time",
      body: (
        <p>
          Each payment covers a whole month or a whole year. Cancelling part-way through a month or a year doesn&apos;t give an
          automatic or prorated refund for the time left: Pro stays on until the period ends instead.
        </p>
      ),
    },
    {
      id: "eligible",
      title: "When a refund is given",
      body: (
        <>
          <p>The full amount of the charge is refunded when:</p>
          <ul>
            <li>you were charged twice for the same period (a duplicate charge);</li>
            <li>a charge was made by mistake, such as an amount different from the one shown at checkout;</li>
            <li>you were charged for a renewal after your cancellation had already gone through; or</li>
            <li>a renewal was shown as failed but still took money, and Pro didn&apos;t continue.</li>
          </ul>
          <p>
            Other requests are looked at one by one, but a refund isn&apos;t guaranteed. Nothing in this policy limits rights you
            have under consumer protection law.
          </p>
          <p>
            If a payment you don&apos;t recognise was made with your card or account, also tell your bank or card issuer.
          </p>
        </>
      ),
    },
    {
      id: "request",
      title: "How to ask for a refund",
      body: (
        <>
          <p>
            To ask for a refund, <ContactLink info={info} to="support" /> within <strong>{REFUND_REQUEST_DAYS} days</strong>{" "}
            of the charge, with:
          </p>
          <ul>
            <li>the email address of the workspace (the Google account you sign in with);</li>
            <li>the date and amount of the charge;</li>
            <li>the Razorpay payment ID, if you have it (it starts with &ldquo;pay_&rdquo;); and</li>
            <li>why you&apos;re asking for a refund.</li>
          </ul>
          <p>
            Never send card numbers, CVV codes, UPI PINs, OTPs or bank passwords. Support never asks for them.
          </p>
          {info.contactEmail ? null : (
            <p>
              The contact link is a public page, so don&apos;t post payment or personal details there. Ask for a private way to
              continue, and the details can be shared there.
            </p>
          )}
        </>
      ),
    },
    {
      id: "processing",
      title: "How refunds are paid",
      body: (
        <>
          <p>
            An approved refund is issued through Razorpay within {REFUND_ISSUE_WORKING_DAYS} working days of approval, and a
            confirmation is sent on the channel you used to ask. It goes back only to the original payment method: the same card,
            UPI account or bank account. It can&apos;t be paid in cash or to a different account.
          </p>
          <p>
            Razorpay says a normal refund usually reaches the payment method within {RAZORPAY_REFUND_DAYS} after it&apos;s issued.
            Your bank may take longer to show it. If it hasn&apos;t arrived by then, ask for the refund&apos;s reference number,
            which your bank can use to trace it.
          </p>
          <p>
            Refunds are made in rupees, for the amount charged. If your card is in another currency, your bank&apos;s exchange rate
            can make the amount you see differ slightly from the original charge.
          </p>
        </>
      ),
    },
    {
      id: "failed",
      title: "Failed renewals",
      body: (
        <p>
          If a renewal payment fails, Razorpay retries it automatically and may ask you to update your payment method. Pro stays
          on while it retries. If every retry fails, the subscription stops, Pro ends and the workspace moves to Free; nothing in
          it is deleted. Pro comes back once a payment for it succeeds, or when you subscribe again on the Billing page.
        </p>
      ),
    },
    {
      id: "price-changes",
      title: "Price changes",
      body: (
        <p>
          A new price for Pro is announced by email or in the app at least {PRICE_CHANGE_NOTICE_DAYS} days before it applies to
          an existing subscription, and it starts with the first renewal after that. A period already paid for isn&apos;t
          charged again. If you don&apos;t want to pay the new price, cancel before that renewal.
        </p>
      ),
    },
    {
      id: "taxes",
      title: "Taxes",
      body: (
        <p>
          Whether a price includes tax such as GST, and how much, is shown at checkout before you pay. The amount shown there is
          the amount charged, and a full refund returns that whole amount, tax included.
        </p>
      ),
    },
    {
      id: "delivery",
      title: "Delivery",
      body: (
        <>
          <p>
            {SITE_NAME} is a software service used online. Nothing is shipped, and there are no physical goods or delivery
            charges.
          </p>
          <p>
            Pro is available in your workspace as soon as Razorpay confirms the payment, usually within a few minutes. The Billing
            page shows your plan and the date it renews or ends. If Pro hasn&apos;t turned on shortly after a successful payment,
            reload the Billing page; if it&apos;s still off, <ContactLink info={info} to="support" /> with the payment ID.
          </p>
        </>
      ),
    },
    {
      id: "contact",
      title: "Contact",
      body: (
        <p>
          {SITE_NAME} is run by {operator}. For cancelling, refunds or any other billing question,{" "}
          <ContactLink info={info} to="support" />.{" "}
          <Link href="/contact">Contact</Link> lists every way to get help.
        </p>
      ),
    },
  ];

  return (
    <LegalDocument
      title="Cancellation & refund policy"
      path="/refunds"
      intro={
        <p>
          How to cancel {SITE_NAME} Pro, when a payment is refunded and how long it takes. In short: cancel any time on the
          Billing page, Pro stays on until the end of the period already paid for, and a charge that shouldn&apos;t have happened
          is refunded in full.
        </p>
      }
      sections={sections}
    />
  );
}
