import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Landmark, LifeBuoy, Mail, MapPin, Phone, ReceiptText } from "lucide-react";
import { publicPageMetadata } from "@/components/marketing/legal/page-metadata";
import { buttonClass } from "@/components/ui/button";
import { SUPPORT_REPLY_WORKING_DAYS } from "@/lib/billing-policy";
import { SITE_NAME, legalInfo } from "@/lib/site";

export const metadata = publicPageMetadata({
  title: "Contact",
  description: `How to reach ${SITE_NAME} support about your workspace, billing, refunds or your data, and who runs the service.`,
  path: "/contact",
});

const HELP_LINKS = [
  { href: "/faq", label: "FAQ", hint: "Answers to common questions, including billing" },
  { href: "/pricing", label: "Pricing", hint: "Plans, prices and what each includes" },
  { href: "/refunds", label: "Cancellation & refund policy", hint: "Cancelling Pro, refunds and delivery" },
  { href: "/privacy", label: "Privacy policy", hint: "What is collected and why" },
  { href: "/data-deletion", label: "Data deletion", hint: "Disconnect accounts or delete everything" },
  { href: "/terms", label: "Terms of service", hint: "The terms for using the service" },
] as const;

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col rounded-2xl border border-line bg-surface p-6 sm:p-7">
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex size-9 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
          {icon}
        </span>
        <h2 className="text-lg font-semibold">{title}</h2>
      </div>
      <div className="mt-4 flex flex-1 flex-col gap-3 text-sm leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

export default function ContactPage() {
  const info = legalInfo();
  const linkClass = "font-medium text-accent-text underline-offset-2 hover:underline";

  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 pb-20 lg:pt-16">
      <header className="max-w-3xl">
        <p className="text-sm font-medium text-accent-text">Help</p>
        <h1 className="mt-2 text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">Contact</h1>
        <p className="mt-6 text-lg leading-relaxed text-ink-2">
          Questions about your workspace, a payment, a refund or your data all go to one place. Many answers are already in the{" "}
          <Link href="/faq" className={linkClass}>
            FAQ
          </Link>
          .
        </p>
      </header>

      <div className="mt-12 grid gap-6 lg:grid-cols-3">
        <Card icon={<LifeBuoy className="size-4" />} title="Support">
          {info.contactEmail ? (
            <p>
              Email{" "}
              <a href={info.contactHref} className={linkClass}>
                {info.contactLabel}
              </a>
              .
            </p>
          ) : (
            <p>
              Ask on{" "}
              <a href={info.contactHref} className={linkClass}>
                {info.contactLabel}
              </a>
              . It&apos;s public, so don&apos;t post payment or personal details there: ask for a private way to continue.
            </p>
          )}
          {info.phone ? (
            <p className="flex items-center gap-2">
              <Phone className="size-4 shrink-0 text-ink-3" aria-hidden />
              <span>
                Phone:{" "}
                <a href={`tel:${info.phone.replace(/[^\d+]/g, "")}`} className={linkClass}>
                  {info.phone}
                </a>
              </span>
            </p>
          ) : null}
          <p>
            Replies usually come within {SUPPORT_REPLY_WORKING_DAYS} working days. Requests about your personal data are answered
            within 30 days at the latest.
          </p>
          <div className="mt-auto pt-2">
            <a href={info.contactHref} className={buttonClass("primary", "md", "h-11 w-full px-5")}>
              <Mail className="size-4" aria-hidden />
              {info.contactEmail ? "Email support" : "Ask a question"}
            </a>
          </div>
        </Card>

        <Card icon={<ReceiptText className="size-4" />} title="Billing questions">
          <p>For a charge, an invoice, cancelling or a refund, include:</p>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-ink-3">
            <li>the email address of the workspace (the Google account you sign in with);</li>
            <li>the date and amount of the charge; and</li>
            <li>the Razorpay payment ID, if you have it.</li>
          </ul>
          <p>
            <strong className="font-semibold text-ink">Never send card numbers, CVV codes, UPI PINs or OTPs.</strong> Support
            never asks for them.
          </p>
          <p>
            You can cancel Pro yourself at any time on the{" "}
            <Link href="/billing" className={linkClass}>
              Billing
            </Link>{" "}
            page. The{" "}
            <Link href="/refunds" className={linkClass}>
              Cancellation &amp; refund policy
            </Link>{" "}
            explains when a payment is refunded.
          </p>
        </Card>

        <Card icon={<Landmark className="size-4" />} title={`Who runs ${SITE_NAME}`}>
          <p>
            {SITE_NAME} is run by <strong className="font-semibold text-ink">{info.operator}</strong>, under the laws of{" "}
            {info.jurisdiction}.
          </p>
          {info.address ? (
            <p className="flex gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
              <span className="whitespace-pre-line">{info.address}</span>
            </p>
          ) : null}
          <p>
            Payments for Pro are processed by Razorpay, and card, UPI and bank details go to Razorpay, not to {SITE_NAME}.
          </p>
        </Card>
      </div>

      <section aria-labelledby="help-links-title" className="mt-16">
        <h2 id="help-links-title" className="text-xl font-semibold tracking-tight">
          Find an answer
        </h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {HELP_LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="group flex h-full items-start justify-between gap-3 rounded-xl border border-line bg-surface px-5 py-4 transition-colors hover:border-line-strong"
              >
                <span>
                  <span className="block font-medium text-ink">{l.label}</span>
                  <span className="mt-0.5 block text-sm text-ink-2">{l.hint}</span>
                </span>
                <ArrowRight className="mt-1 size-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
