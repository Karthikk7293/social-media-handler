import Link from "next/link";
import { ContactLink } from "@/components/marketing/legal/contact";
import { LegalDocument, type LegalSection } from "@/components/marketing/legal/legal-document";
import { publicPageMetadata } from "@/components/marketing/legal/page-metadata";
import { PAYMENT_METHODS, PRICE_CHANGE_NOTICE_DAYS, proPriceSentence } from "@/lib/billing-policy";
import { SITE_NAME, legalInfo } from "@/lib/site";

export const metadata = publicPageMetadata({
  title: "Terms of service",
  description: `The terms for using ${SITE_NAME}: your connected accounts, your content, acceptable use, plans, payments through Razorpay, cancelling, and liability.`,
  path: "/terms",
});

export default function TermsPage() {
  const info = legalInfo();
  const { operator, jurisdiction } = info;

  const sections: LegalSection[] = [
    {
      id: "acceptance",
      title: "Accepting these terms",
      body: (
        <>
          <p>
            These terms are an agreement between you and {operator} (&ldquo;we&rdquo;, &ldquo;us&rdquo;), who runs {SITE_NAME}{" "}
            (the &ldquo;service&rdquo;). By signing up, signing in or otherwise using the service, you agree to them.
          </p>
          <p>
            If you use the service for a company or another organisation, you agree on its behalf and confirm that you&apos;re
            allowed to. If you don&apos;t agree with these terms, please don&apos;t use the service.
          </p>
        </>
      ),
    },
    {
      id: "service",
      title: "The service",
      body: (
        <>
          <p>The service lets you connect social media accounts and, from one place:</p>
          <ul>
            <li>write, schedule and publish posts, Stories, Reels and Shorts;</li>
            <li>read and reply to comments, messages and mentions; and</li>
            <li>see analytics and export reports.</li>
          </ul>
          <p>
            It works through the official APIs of Instagram, Facebook, YouTube and X, so what it can do depends on what each
            platform allows. Platforms change their APIs and rules, and features may change, pause or stop working as a result.
            For example, until Meta has reviewed the service, you may not be able to connect Instagram and Facebook accounts.
          </p>
          <p>
            Until an account or service is connected, parts of the app show sample data marked Demo. Nothing in demo mode is
            saved or posted. The same goes for the interactive demo, which anyone can try without signing in.
          </p>
        </>
      ),
    },
    {
      id: "eligibility",
      title: "Eligibility and your account",
      body: (
        <>
          <p>
            You must be at least 18 years old to use the service. We ask for your date of birth when you sign up, and the date
            you give must be true.
          </p>
          <p>
            You sign up and sign in with Google, or with your email address (your username) and a password. With a password, you
            confirm your email address through the link we send before you can sign in. Your first sign-in creates your account
            and one private workspace for you. The details you give us, such as your name and email address, must be accurate.
          </p>
          <p>
            Keep your sign-in secure: choose a password you don&apos;t use anywhere else, don&apos;t share it, and keep your Google
            account and email account secure too, since a password reset link goes to your email. You&apos;re responsible for what
            happens under your sign-in. Tell us straight away if you think someone has used it without your permission, and change
            your password in Settings.
          </p>
          <p>You can delete your account and everything in your workspace at any time under Settings in the app.</p>
        </>
      ),
    },
    {
      id: "connected-accounts",
      title: "Your connected accounts and platform terms",
      body: (
        <>
          <p>
            When you connect an Instagram, Facebook, YouTube or X account, you allow the service to act for that account in the
            ways the platform&apos;s permission screen describes: for example, publishing the posts you schedule, reading
            analytics, and sending the replies you write. You must have the right to manage every account you connect.
          </p>
          <p>Each platform&apos;s own terms and policies still apply to you, and you must follow them when you use the service:</p>
          <ul>
            <li>
              <strong>YouTube.</strong> The service uses YouTube API Services. By using its YouTube features, you agree to be bound
              by the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>.
            </li>
            <li>
              <strong>Instagram and Facebook.</strong> The <a href="https://help.instagram.com/581066165581870">Instagram Terms of Use</a>,
              the <a href="https://www.facebook.com/terms.php">Meta Terms of Service</a> and the Meta policies they refer to.
            </li>
            <li>
              <strong>X.</strong> The <a href="https://x.com/tos">X Terms of Service</a> and the rules and policies it refers to.
            </li>
          </ul>
          <p>
            You can disconnect an account at any time on the Accounts page, or revoke the service&apos;s access on the platform
            itself. <Link href="/data-deletion">Data deletion</Link> explains both.
          </p>
        </>
      ),
    },
    {
      id: "content",
      title: "Your content",
      body: (
        <>
          <p>
            You own the posts, captions, images, videos, replies and anything else you create or upload (&ldquo;your
            content&rdquo;). We don&apos;t claim any ownership of it.
          </p>
          <p>
            You give us a limited, non-exclusive, worldwide, royalty-free licence to store, copy, process and transmit your
            content only as needed to run the service for you. For example: keeping a draft, converting an image to JPEG for
            Instagram, and publishing a post to the accounts you chose at the time you chose. The licence ends when your content
            is deleted from the service, apart from copies that remain in backups for a limited time.
          </p>
          <p>You&apos;re responsible for your content, and you confirm that you have the rights needed to publish it.</p>
        </>
      ),
    },
    {
      id: "acceptable-use",
      title: "Acceptable use",
      body: (
        <>
          <p>Don&apos;t use the service to:</p>
          <ul>
            <li>publish anything illegal, or anything that infringes other people&apos;s rights, such as copyright, trademarks or privacy;</li>
            <li>send spam, fake engagement, or impersonate someone;</li>
            <li>harass, threaten or abuse anyone;</li>
            <li>break a platform&apos;s terms or get around its limits;</li>
            <li>access accounts or data you aren&apos;t authorised to use;</li>
            <li>probe, overload, scrape or attack the service, or get around its security; or</li>
            <li>resell the service or provide it to others without our written agreement.</li>
          </ul>
          <p>We may remove content from the service or limit features to stop misuse.</p>
        </>
      ),
    },
    {
      id: "plans",
      title: "Plans, payments and cancellation",
      body: (
        <>
          <p>
            The <Link href="/pricing">pricing page</Link> lists the Free, Pro and Enterprise plans and what each includes. Free
            costs nothing and needs no card. Enterprise is priced in a separate written agreement; for Enterprise,{" "}
            <ContactLink info={info} />.
          </p>
          <h3>Payments</h3>
          <ul>
            <li>
              <strong>Processor.</strong> Payments are processed by Razorpay through Razorpay Checkout. You pay with{" "}
              {PAYMENT_METHODS}, and those details go to Razorpay, not to us.{" "}
              <a href="https://razorpay.com/privacy/">Razorpay&apos;s privacy policy</a> covers how it handles them.
            </li>
            <li>
              <strong>Currency.</strong> Pro is billed in Indian rupees (INR): {proPriceSentence()}. Prices shown in other
              currencies are for reference only.
            </li>
            <li>
              <strong>Recurring billing.</strong> Pro is paid in advance for a month or a year, and renews automatically at the
              end of each period at the then-current price until it&apos;s cancelled. By subscribing, you authorise us, through
              Razorpay, to charge your chosen payment method for each renewal.
            </li>
            <li>
              <strong>Taxes.</strong> Whether a price includes tax such as GST, and how much, is shown at checkout before you pay.
              The amount shown there is the amount charged.
            </li>
          </ul>
          <h3>Cancelling and refunds</h3>
          <ul>
            <li>
              You can cancel Pro at any time on the Billing page in the app. Cancelling stops future renewals; Pro stays on until
              the end of the period already paid for, and then your workspace moves to Free.
            </li>
            <li>
              Deleting your account cancels the subscription straight away, and the rest of the period isn&apos;t refunded.
            </li>
            <li>
              Payments aren&apos;t refunded for part of a period. Refunds are given as the{" "}
              <Link href="/refunds">Cancellation &amp; refund policy</Link> describes, for example for duplicate or mistaken
              charges, or as the law requires.
            </li>
          </ul>
          <h3>Failed payments and price changes</h3>
          <ul>
            <li>
              If a renewal payment fails, Razorpay retries it. If it still can&apos;t be collected, Pro ends and your workspace
              moves to Free until a payment succeeds or you subscribe again. Nothing in your workspace is deleted.
            </li>
            <li>
              We may change prices. We&apos;ll tell you by email or in the app at least {PRICE_CHANGE_NOTICE_DAYS} days before a
              new price applies to your subscription, and it starts with the first renewal after that. If you don&apos;t agree,
              cancel before that renewal.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: "availability",
      title: "Availability",
      body: (
        <>
          <p>
            We work to keep the service running well, but we don&apos;t promise that it will always be available, uninterrupted or
            free of errors. It relies on the platforms&apos; APIs and on hosting, database, media and scheduling providers, any of
            which can fail or change. A scheduled post can be delayed or fail, so check important posts on the platform.
          </p>
          <p>
            The service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. As far as the law allows, we disclaim all
            warranties, express or implied, including merchantability, fitness for a particular purpose and non-infringement.
          </p>
        </>
      ),
    },
    {
      id: "liability",
      title: "Limitation of liability",
      body: (
        <>
          <p>
            As far as the law allows, we aren&apos;t liable for any indirect, incidental, special, consequential or punitive
            damages, or for lost profits, revenue, data, followers or goodwill, arising from your use of the service. That
            includes a post that goes out late, goes out with an error or doesn&apos;t go out at all, and any action a platform
            takes on your account.
          </p>
          <p>
            Our total liability for any claim about the service is limited to the amount you paid us for the service in the 12
            months before the event the claim is about.
          </p>
          <p>Nothing in these terms limits liability that can&apos;t be limited by law.</p>
        </>
      ),
    },
    {
      id: "termination",
      title: "Suspension and termination",
      body: (
        <>
          <p>
            You can stop using the service at any time. Disconnect your accounts and, if you like, ask us to delete your data as
            described in <Link href="/data-deletion">Data deletion</Link>.
          </p>
          <p>
            We may suspend or end your access if you break these terms, if a platform requires it, if your use puts the service
            or other people at risk, or if we stop offering the service. Where it&apos;s reasonable, we&apos;ll tell you first. When
            access ends, we delete your data as described in the <Link href="/privacy">Privacy policy</Link>.
          </p>
          <p>
            The parts of these terms that by their nature should continue after termination do so, including ownership of your
            content, the disclaimers, the limitation of liability and governing law.
          </p>
        </>
      ),
    },
    {
      id: "changes",
      title: "Changes to these terms",
      body: (
        <p>
          We may update these terms as the service changes. We&apos;ll change the effective date
          at the top, and for important changes we&apos;ll tell you in the app or by email before they take effect. If you keep
          using the service after that, the updated terms apply. If you don&apos;t agree with them, stop using the service and ask
          us to delete your data.
        </p>
      ),
    },
    {
      id: "law",
      title: "Governing law",
      body: (
        <p>
          These terms are governed by the laws of {jurisdiction}, and the courts of {jurisdiction} have jurisdiction over any
          dispute about them, unless the law where you live gives you the right to bring a claim in your local courts.
        </p>
      ),
    },
    {
      id: "contact",
      title: "Contact",
      body: (
        <p>
          The service is run by {operator}. For questions about these terms, <ContactLink info={info} />.
        </p>
      ),
    },
  ];

  return (
    <LegalDocument
      title="Terms of service"
      path="/terms"
      intro={
        <p>
          These terms cover your use of {SITE_NAME}, a tool for scheduling posts, reading analytics and replying to comments and
          messages on Instagram, Facebook, YouTube and X. They&apos;re written to be read; if anything is unclear,{" "}
          <a href="#contact" className="font-medium text-accent-text underline-offset-2 hover:underline">
            ask us
          </a>
          .
        </p>
      }
      sections={sections}
    />
  );
}
