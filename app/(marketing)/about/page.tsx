import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { publicPageMetadata } from "@/components/marketing/legal/page-metadata";
import { buttonClass } from "@/components/ui/button";
import { proPriceSentence } from "@/lib/billing-policy";
import { SITE_NAME, SITE_REPO, legalInfo } from "@/lib/site";

export const metadata = publicPageMetadata({
  title: "About",
  description: `What ${SITE_NAME} is, who runs it, how it's paid for and how your data is handled.`,
  path: "/about",
});

export default function AboutPage() {
  const info = legalInfo();
  const linkClass = "font-medium text-accent-text underline-offset-2 hover:underline";

  return (
    <div className="mx-auto max-w-3xl px-5 pt-10 pb-20 lg:pt-16">
      <header>
        <p className="text-sm font-medium text-accent-text">About</p>
        <h1 className="mt-2 text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">
          About {SITE_NAME}
        </h1>
        <p className="mt-6 text-lg leading-relaxed text-ink-2">
          {SITE_NAME} is a web app for running social media accounts from one place: write and schedule posts for Instagram,
          Facebook, YouTube and X, see how they perform, and reply to comments and messages in one inbox.
        </p>
      </header>

      <div className="mt-12 flex flex-col gap-10 leading-relaxed text-ink-2">
        <section aria-labelledby="who-title">
          <h2 id="who-title" className="text-xl font-semibold tracking-tight text-ink">
            Who runs it
          </h2>
          <p className="mt-3">
            {SITE_NAME} is run by {info.operator}, under the laws of {info.jurisdiction}. For questions, support or billing, see{" "}
            <Link href="/contact" className={linkClass}>
              Contact
            </Link>
            .
          </p>
        </section>

        <section aria-labelledby="how-title">
          <h2 id="how-title" className="text-xl font-semibold tracking-tight text-ink">
            How it works
          </h2>
          <p className="mt-3">
            Anyone 18 or older can sign up with a Google account or an email address and password, and each person gets a
            private workspace that nobody else can see. Accounts
            connect through each platform&apos;s official sign-in and API, and their tokens are encrypted before they&apos;re
            stored. Visitors can try everything first in the{" "}
            <Link href="/demo" className={linkClass}>
              interactive demo
            </Link>
            , where nothing is saved or posted.
          </p>
        </section>

        <section aria-labelledby="paid-title">
          <h2 id="paid-title" className="text-xl font-semibold tracking-tight text-ink">
            How it&apos;s paid for
          </h2>
          <p className="mt-3">
            The Free plan costs nothing. Pro is a subscription billed in Indian rupees through Razorpay ({proPriceSentence()}),
            and it can be cancelled at any time. Enterprise is priced for each team. There are no ads, and data is never sold.
            See{" "}
            <Link href="/pricing" className={linkClass}>
              Pricing
            </Link>{" "}
            and the{" "}
            <Link href="/refunds" className={linkClass}>
              Cancellation &amp; refund policy
            </Link>
            .
          </p>
        </section>

        <section aria-labelledby="open-title">
          <h2 id="open-title" className="text-xl font-semibold tracking-tight text-ink">
            Open source
          </h2>
          <p className="mt-3">
            The code is public{" "}
            <a href={SITE_REPO} className={linkClass} rel="noopener">
              on GitHub
            </a>
            , so anyone can see how it handles data, or run their own copy.
          </p>
        </section>
      </div>

      <div className="mt-12 flex flex-wrap gap-3">
        <Link href="/signup" className={buttonClass("primary", "md", "h-11 px-5")}>
          Sign up free
          <ArrowRight className="size-4" aria-hidden />
        </Link>
        <Link href="/demo" className={buttonClass("secondary", "md", "h-11 px-5")}>
          Try the demo
        </Link>
      </div>
    </div>
  );
}
