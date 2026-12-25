"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { BILLED_CURRENCY } from "@/lib/billing-policy";
import { CURRENCIES, PLANS, formatPrice, yearlySavingPercent, type Billing, type Currency, type Plan } from "@/lib/pricing";
import { cn } from "@/lib/utils";

const CURRENCY_NAMES: Record<Currency, string> = { USD: "US dollars", INR: "Indian rupees" };

/** The billed currency first; the others are for reference. */
const CURRENCY_ORDER: Currency[] = [BILLED_CURRENCY, ...CURRENCIES.filter((c) => c !== BILLED_CURRENCY)];

function currencyLabel(c: Currency): string {
  return c === BILLED_CURRENCY ? CURRENCY_NAMES[c] : `${CURRENCY_NAMES[c]}, for reference`;
}

/** The best yearly saving among the priced plans, in this currency. */
function bestSaving(currency: Currency): number {
  return Math.max(0, ...PLANS.map((p) => (p.price ? yearlySavingPercent(p.price[currency]) : 0)));
}

/**
 * The billing and currency switches and the three plan cards. Defaults to
 * yearly in rupees, the currency Pro is billed in (through Razorpay), which is
 * also what the server renders. Other currencies are shown for reference only,
 * and each card then says what is actually charged in rupees.
 */
export function PricingPlans() {
  const [billing, setBilling] = useState<Billing>("yearly");
  const [currency, setCurrency] = useState<Currency>(BILLED_CURRENCY);
  const saving = bestSaving(currency);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Segmented<Billing>
          legend="Billing period"
          value={billing}
          onChange={setBilling}
          options={[
            { value: "monthly", label: "Monthly" },
            {
              value: "yearly",
              label: "Yearly",
              extra:
                saving > 0 ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-px text-[11px] font-semibold",
                      billing === "yearly" ? "bg-accent-ink/20 text-accent-ink" : "bg-good-soft text-good",
                    )}
                  >
                    Save {saving}%
                  </span>
                ) : null,
            },
          ]}
        />
        <Segmented<Currency>
          legend="Currency"
          value={currency}
          onChange={setCurrency}
          options={CURRENCY_ORDER.map((c) => ({ value: c, label: c, srLabel: currencyLabel(c) }))}
        />
      </div>
      <p className="sr-only" aria-live="polite">
        Showing {billing} prices in {currencyLabel(currency)}.
      </p>

      <ul className="mx-auto mt-12 grid max-w-xl gap-6 lg:max-w-none lg:grid-cols-3">
        {PLANS.map((plan) => (
          <PlanCard key={plan.id} plan={plan} billing={billing} currency={currency} />
        ))}
      </ul>
    </div>
  );
}

interface Option<T extends string> {
  value: T;
  label: string;
  /** Read instead of the label, e.g. "US dollars" for "USD". */
  srLabel?: string;
  extra?: ReactNode;
}

/** A segmented control built on native radio buttons: radiogroup semantics and arrow keys come for free. */
function Segmented<T extends string>({
  legend,
  value,
  onChange,
  options,
}: {
  legend: string;
  value: T;
  onChange: (value: T) => void;
  options: Option<T>[];
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="inline-flex rounded-full border border-line bg-surface p-1 shadow-sm">
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <label
              key={o.value}
              className={cn(
                "flex h-9 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                checked ? "bg-accent text-accent-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              {o.srLabel ? (
                <>
                  <span aria-hidden>{o.label}</span>
                  <span className="sr-only">{o.srLabel}</span>
                </>
              ) : (
                o.label
              )}
              {o.extra}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function PlanCard({ plan, billing, currency }: { plan: Plan; billing: Billing; currency: Currency }) {
  const price = plan.price?.[currency] ?? null;
  const free = price !== null && price.monthly === 0 && price.yearly === 0;
  const amount = price ? (billing === "yearly" ? price.yearly : price.monthly) : null;
  const saving = price ? yearlySavingPercent(price) : 0;

  // What is actually charged, in the billed currency, whichever currency is on show.
  const billed = plan.price?.[BILLED_CURRENCY] ?? null;
  let note: string;
  if (price === null || billed === null) note = "Priced for your accounts and team";
  else if (free) note = "Free plan, no card needed";
  else if (currency !== BILLED_CURRENCY)
    note =
      billing === "yearly"
        ? `Reference price. Billed in rupees: ${formatPrice(billed.yearly * 12, BILLED_CURRENCY)} a year`
        : `Reference price. Billed in rupees: ${formatPrice(billed.monthly, BILLED_CURRENCY)} a month`;
  else if (billing === "yearly") note = `Billed yearly: ${formatPrice(price.yearly * 12, currency)} a year`;
  else note = saving > 0 ? `Billed monthly. Save ${saving}% with yearly billing.` : "Billed monthly";

  return (
    <li
      className={cn(
        "relative flex flex-col rounded-2xl border bg-surface p-6 sm:p-7",
        plan.recommended
          ? "border-accent shadow-[0_0_0_1px_var(--accent),0_30px_70px_-40px_rgba(0,0,0,0.45)]"
          : "border-line",
      )}
    >
      {plan.recommended ? (
        <span className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-ink sm:left-7">
          Recommended
        </span>
      ) : null}
      <h3 className="text-xl font-semibold">{plan.name}</h3>
      <p className="mt-1 text-sm text-ink-2">{plan.tagline}</p>

      <div key={`${billing}-${currency}`} className="lp-swap mt-6 min-h-[5.25rem]">
        <p className="flex items-baseline gap-1.5">
          {amount !== null ? (
            <>
              <span className="tabular text-4xl font-semibold tracking-tight">{formatPrice(amount, currency)}</span>
              <span aria-hidden className="text-sm text-ink-2">
                /month
              </span>
              <span className="sr-only">per month</span>
            </>
          ) : (
            <span className="text-4xl font-semibold tracking-tight">Custom</span>
          )}
        </p>
        <p className="mt-2 text-sm text-ink-2">{note}</p>
      </div>

      <Link
        href={plan.cta.href}
        className={buttonClass(plan.recommended ? "primary" : "secondary", "md", "mt-6 h-11 w-full text-[15px]")}
      >
        {plan.cta.label}
      </Link>

      <p className="mt-7 border-t border-line pt-6 text-sm font-medium">Includes</p>
      <ul className="mt-3 flex flex-col gap-2.5 text-sm">
        {plan.highlights.map((h) => (
          <li key={h} className="flex gap-2.5">
            <Check className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden />
            {h}
          </li>
        ))}
      </ul>
    </li>
  );
}
