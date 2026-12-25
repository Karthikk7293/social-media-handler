"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { confirmCheckoutAction, startCheckoutAction } from "@/app/actions/billing";
import { Button } from "@/components/ui/button";
import { INTERVAL_LABELS, RAZORPAY_CHECKOUT_SCRIPT, type BillingInterval, type CheckoutSuccess, type ProPriceOption } from "@/lib/billing";
import { cn } from "@/lib/utils";

/* Just the parts of Razorpay Checkout (checkout.js) this page uses. */
interface CheckoutFailure {
  error?: { description?: string };
}
interface RazorpayCheckout {
  open(): void;
  on(event: "payment.failed", handler: (response: CheckoutFailure) => void): void;
}
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayCheckout;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let checkoutScript: Promise<RazorpayConstructor> | null = null;

/** Loads checkout.js once, on the first Upgrade click (never on page load). A failed load can be retried. */
function loadCheckout(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  checkoutScript ??= new Promise<RazorpayConstructor>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = RAZORPAY_CHECKOUT_SCRIPT;
    script.async = true;
    script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error("Checkout didn't start")));
    script.onerror = () => {
      script.remove();
      reject(new Error("Checkout didn't load"));
    };
    document.head.appendChild(script);
  }).catch((err: unknown) => {
    checkoutScript = null;
    throw err;
  });
  return checkoutScript;
}

type Step = "starting" | "paying" | "confirming";

/**
 * Pro's monthly/yearly choice and the Upgrade button. The server creates the
 * subscription and picks the plan; this only opens Razorpay Checkout with the
 * options it returns, then hands Checkout's reply back to the server, which
 * verifies its signature before anything changes.
 */
export function UpgradeForm({
  options,
  defaultInterval,
  disabledReason,
}: {
  options: ProPriceOption[];
  defaultInterval: BillingInterval;
  /** Why Upgrade is switched off (payments not configured, already subscribed), or null. */
  disabledReason: string | null;
}) {
  const router = useRouter();
  const [choice, setChoice] = useState<BillingInterval>(defaultInterval);
  const [step, setStep] = useState<Step | null>(null);
  const [error, setError] = useState<string | null>(null);
  const disabled = disabledReason !== null || options.length === 0;
  const busy = step !== null;
  const selected = options.find((o) => o.interval === choice) ?? options[0];

  async function confirm(response: CheckoutSuccess) {
    setStep("confirming");
    const result = await confirmCheckoutAction(response);
    if (result.ok) {
      toast.success(result.message ?? "Payment received. You're on Pro.");
      router.refresh();
    } else {
      setError(result.error);
    }
    setStep(null);
  }

  async function upgrade() {
    if (!selected) return;
    setError(null);
    setStep("starting");
    const started = await startCheckoutAction(selected.interval);
    if (!started.ok || !started.data) {
      setError(started.ok ? "Couldn't start the checkout. Please try again." : started.error);
      setStep(null);
      return;
    }

    let Razorpay: RazorpayConstructor;
    try {
      Razorpay = await loadCheckout();
    } catch {
      setError("Razorpay's checkout didn't load. Check your connection (an ad or script blocker can stop it) and try again.");
      setStep(null);
      return;
    }

    const checkout = new Razorpay({
      ...started.data,
      handler: (response: CheckoutSuccess) => void confirm(response),
      modal: {
        confirm_close: true,
        ondismiss: () => setStep((current) => (current === "paying" ? null : current)),
      },
    });
    checkout.on("payment.failed", (response) => {
      const reason = response.error?.description?.slice(0, 200);
      setError(`That payment didn't go through${reason ? `: ${reason}` : ""}. You can try again in the checkout window.`);
    });
    setStep("paying");
    checkout.open();
  }

  const label =
    step === "starting" ? "Starting checkout…" : step === "paying" ? "Waiting for payment…" : step === "confirming" ? "Confirming payment…" : "Upgrade to Pro";

  return (
    <div className="flex flex-col gap-4">
      <fieldset disabled={disabled || busy} className="min-w-0">
        <legend className="text-sm font-medium text-ink">Billing period</legend>
        <div className={cn("mt-2 grid gap-2", options.length > 1 && "sm:grid-cols-2")}>
          {options.map((o) => {
            const checked = o.interval === selected?.interval;
            return (
              <label
                key={o.interval}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[:disabled]:cursor-not-allowed has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/30",
                  checked ? "border-accent bg-accent-soft" : "border-line bg-surface hover:bg-surface-2",
                )}
              >
                <input
                  type="radio"
                  name="interval"
                  value={o.interval}
                  checked={checked}
                  onChange={() => setChoice(o.interval)}
                  className="mt-1 size-4 accent-accent"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">{INTERVAL_LABELS[o.interval]}</span>
                  <span className="block text-sm text-ink">{o.label}</span>
                  <span className="block text-xs text-ink-2">{o.note}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <Button
          onClick={upgrade}
          disabled={disabled || busy}
          aria-describedby={disabledReason ? "upgrade-disabled-reason" : undefined}
          className="w-full sm:w-auto sm:self-start"
        >
          {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
          {label}
        </Button>
        {disabledReason ? (
          <p id="upgrade-disabled-reason" className="text-xs text-ink-2">
            {disabledReason}
          </p>
        ) : selected ? (
          <p className="text-xs text-ink-2">
            {selected.label}, renews automatically until you cancel. You pay in Razorpay&apos;s secure checkout.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        ) : null}
        <p role="status" className="sr-only">
          {step === "confirming" ? "Confirming your payment…" : ""}
        </p>
      </div>
    </div>
  );
}
