import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { BILLED_CURRENCY } from "@/lib/billing-policy";
import { PLANS, formatPrice } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";

/** Three compact plan cards (yearly prices in rupees, the billed currency) and a link to /pricing. */
export function PricingTeaser() {
  return (
    <section aria-labelledby="pricing-teaser-title">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
        <SectionHeading
          id="pricing-teaser-title"
          eyebrow="Pricing"
          title="Start free, upgrade when you post every day"
          lead="Free stays free, with no card needed. Pro is billed in rupees through Razorpay, and you can cancel any time."
          className="reveal"
        />
        <ul className="mx-auto mt-14 grid max-w-5xl gap-4 md:grid-cols-3">
          {PLANS.map((plan) => {
            const price = plan.price?.[BILLED_CURRENCY] ?? null;
            return (
              <li
                key={plan.id}
                className={cn(
                  "reveal relative flex flex-col rounded-2xl border bg-surface p-6",
                  plan.recommended ? "border-accent shadow-[0_0_0_1px_var(--accent)]" : "border-line",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold">{plan.name}</h3>
                  {plan.recommended ? (
                    <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-text">Recommended</span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-ink-2">{plan.tagline}</p>
                <p className="mt-5 flex items-baseline gap-1.5">
                  {price ? (
                    <>
                      <span className="tabular text-3xl font-semibold tracking-tight">{formatPrice(price.yearly, BILLED_CURRENCY)}</span>
                      <span className="text-sm text-ink-2">{price.yearly > 0 ? "a month, billed yearly" : "a month"}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-3xl font-semibold tracking-tight">Custom</span>
                      <span className="text-sm text-ink-2">for your team</span>
                    </>
                  )}
                </p>
                <ul className="mt-5 mb-6 flex flex-col gap-2 text-sm">
                  {plan.highlights.slice(0, 3).map((h) => (
                    <li key={h} className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden />
                      {h}
                    </li>
                  ))}
                </ul>
                <Link
                  href={plan.cta.href}
                  className={buttonClass(plan.recommended ? "primary" : "secondary", "md", "mt-auto w-full")}
                >
                  {plan.cta.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="reveal mt-8 text-center">
          <Link href="/pricing" className="inline-flex items-center gap-1.5 font-medium text-accent-text hover:underline">
            See full pricing
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </p>
      </div>
    </section>
  );
}
