import type { Metadata } from "next";
import Link from "next/link";
import { Check, CircleAlert, CircleCheck, CircleDashed, Clock, FlaskConical, Info, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PageHeader } from "@/components/ui/page-header";
import {
  INTERVAL_LABELS,
  STATUS_LABELS,
  canCancel,
  canStartCheckout,
  formatBillingDate,
  isBillingInterval,
  proPriceOptions,
  type BillingInterval,
  type BillingStatus,
  type BillingView,
} from "@/lib/billing";
import { PLANS } from "@/lib/pricing";
import { can } from "@/server/auth/access";
import { requireUser } from "@/server/auth/viewer";
import { getBillingOverview } from "@/server/services/billing";
import { CancelSubscription } from "./cancel-subscription";
import { UpgradeForm } from "./upgrade-form";

export const metadata: Metadata = { title: "Billing" };

const link = "font-medium text-accent-text underline-offset-2 hover:underline";

const STATUS_LOOK: Record<BillingStatus, { tone: "neutral" | "good" | "warn" | "bad"; icon: LucideIcon }> = {
  none: { tone: "neutral", icon: CircleDashed },
  created: { tone: "neutral", icon: CircleDashed },
  authenticated: { tone: "good", icon: CircleCheck },
  active: { tone: "good", icon: CircleCheck },
  pending: { tone: "warn", icon: Clock },
  halted: { tone: "bad", icon: CircleAlert },
  cancelled: { tone: "neutral", icon: CircleDashed },
  completed: { tone: "neutral", icon: CircleDashed },
  expired: { tone: "neutral", icon: CircleDashed },
  paused: { tone: "warn", icon: Clock },
};

/** Status as an icon and words, never colour alone. */
function StatusBadge({ view }: { view: BillingView }) {
  if (view.cancelAtPeriodEnd) {
    return (
      <Badge tone="warn">
        <Clock className="size-3.5" aria-hidden /> Cancelled, ends {view.currentPeriodEnd ? formatBillingDate(view.currentPeriodEnd) : "soon"}
      </Badge>
    );
  }
  const look = STATUS_LOOK[view.status];
  const Icon = look.icon;
  return (
    <Badge tone={look.tone}>
      <Icon className="size-3.5" aria-hidden /> {STATUS_LABELS[view.status]}
    </Badge>
  );
}

/** One or two sentences on where the subscription stands and what happens next. */
function statusSentence(view: BillingView): string {
  const end = view.currentPeriodEnd ? formatBillingDate(view.currentPeriodEnd) : null;
  if (view.cancelAtPeriodEnd) return `Pro until ${end ?? "the end of the period you paid for"}. It won't renew, and nothing more is charged. After that your workspace is on Free.`;
  switch (view.status) {
    case "none":
      return "Your workspace is on Free. Nothing is charged.";
    case "created":
      return "You started a checkout but didn't finish it, so nothing was charged. You're on Free.";
    case "authenticated":
      return "Payment authorised: Pro is on while Razorpay confirms the first charge.";
    case "active":
      return end ? `Renews on ${end}.` : "Pro is on and renews automatically.";
    case "pending":
      return "Your last payment didn't go through. Razorpay is retrying, and Pro stays on meanwhile. Check the card or UPI mandate you paid with.";
    case "halted":
      return "Payments failed and Razorpay stopped retrying, so your workspace is back on Free. Upgrade again to restart Pro.";
    case "paused":
      return "Your subscription is paused, so nothing is charged and your workspace is on Free.";
    case "cancelled":
    case "completed":
    case "expired":
      return "Your Pro subscription has ended. Your workspace is on Free.";
  }
}

/**
 * The workspace's plan, and Pro through Razorpay: monthly or yearly in INR,
 * cancel at the end of the paid period. Until the Razorpay keys are set the
 * page is a Demo with Upgrade switched off and the reason shown.
 */
export default async function BillingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireUser();
  const [{ view, payments }, params] = await Promise.all([getBillingOverview(), searchParams]);
  const canSetup = can(viewer, "setup:view");

  const pro = PLANS.find((p) => p.id === "pro");
  const prices = proPriceOptions();
  const options = prices ? payments.intervals.map((interval) => prices[interval]) : [];
  const asked = typeof params.interval === "string" && isBillingInterval(params.interval) ? params.interval : null;
  const defaultInterval: BillingInterval =
    asked && payments.intervals.includes(asked) ? asked : payments.intervals.includes("yearly") ? "yearly" : (payments.intervals[0] ?? "monthly");
  // Arriving from the pricing page's "Choose Pro" (through sign-up): point at the Pro card.
  const pickedPro = params.plan === "pro" && view.plan === "free";

  const offReason = payments.enabled
    ? null
    : canSetup
      ? "Payments aren't switched on yet: add the Razorpay keys and plan ids on the Setup page. Nothing can be charged until then."
      : "Payments aren't switched on yet, so Pro can't be bought here. Nothing is charged.";

  const upgradeBlocked =
    offReason ??
    (view.cancelAtPeriodEnd
      ? `Pro is already paid for until ${view.currentPeriodEnd ? formatBillingDate(view.currentPeriodEnd) : "the end of this period"}. You can subscribe again after it ends.`
      : canStartCheckout(view)
        ? null
        : "Your workspace is already on Pro.");

  const price = view.interval && prices ? prices[view.interval] : null;

  return (
    <>
      <PageHeader
        title="Billing"
        description="Your workspace's plan and payments. Pro is billed in Indian rupees through Razorpay, and you can cancel at any time."
        badge={
          offReason ? (
            <DemoBadge reason={offReason} href={canSetup ? "/setup#payments" : null} />
          ) : payments.testMode ? (
            <Badge tone="warn">
              <FlaskConical className="size-3.5" aria-hidden /> Test mode
            </Badge>
          ) : null
        }
        actions={
          <ButtonLink href="/pricing" variant="secondary">
            Compare plans
          </ButtonLink>
        }
      />

      {payments.enabled && payments.testMode ? (
        <p className="mb-6 flex max-w-5xl gap-2 rounded-lg border border-warn/60 bg-warn-soft p-3 text-sm text-ink">
          <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong className="font-semibold">Test mode.</strong> Payments use Razorpay&apos;s test keys, so nothing is really charged. Pay with
            one of Razorpay&apos;s test cards.
          </span>
        </p>
      ) : null}

      <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Current plan" description="What this workspace is on right now." actions={<StatusBadge view={view} />} />
          <CardBody className="flex flex-col gap-4">
            <p className="text-3xl font-semibold tracking-tight">{view.plan === "pro" ? "Pro" : "Free"}</p>
            {view.plan === "pro" ? (
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-ink-2">Billing period</dt>
                  <dd className="mt-0.5 font-medium">
                    {view.interval ? `${INTERVAL_LABELS[view.interval]}${price ? `: ${price.label}` : ""}` : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-2">{view.cancelAtPeriodEnd ? "Pro until" : "Current period ends"}</dt>
                  <dd className="mt-0.5 font-medium">{view.currentPeriodEnd ? formatBillingDate(view.currentPeriodEnd) : "—"}</dd>
                </div>
              </dl>
            ) : null}
            <p className="text-sm text-ink-2">{statusSentence(view)}</p>
            {canCancel(view) ? (
              <CancelSubscription
                until={view.currentPeriodEnd}
                disabledReason={
                  payments.enabled ? null : "Payments are switched off here right now, so the subscription can't be changed. Contact us to cancel it."
                }
              />
            ) : null}
          </CardBody>
        </Card>

        <Card id="pro" className={pickedPro ? "border-accent ring-2 ring-accent/20" : undefined}>
          <CardHeader
            title={view.plan === "pro" ? "What Pro includes" : "Upgrade to Pro"}
            description={pickedPro ? "You picked Pro on the pricing page. Choose monthly or yearly billing below." : pro?.tagline}
          />
          <CardBody className="flex flex-col gap-5">
            {pro ? (
              <ul className="flex flex-col gap-1.5 text-sm text-ink-2">
                {pro.highlights.map((h) => (
                  <li key={h} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-good" aria-hidden />
                    {h}
                  </li>
                ))}
              </ul>
            ) : null}
            {view.plan === "free" ? <UpgradeForm options={options} defaultInterval={defaultInterval} disabledReason={upgradeBlocked} /> : null}
          </CardBody>
        </Card>
      </div>

      <p className="mt-6 flex max-w-5xl gap-2 text-xs leading-relaxed text-ink-2">
        <Info className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
        <span>
          Payments are handled by Razorpay: card, UPI and bank details go straight to Razorpay, and this app never sees or stores them. Pro
          renews automatically until you cancel; cancelling stops future charges and Pro stays until the end of the period you paid for.
          Read the{" "}
          <Link href="/refunds" className={link}>
            cancellation and refund policy
          </Link>
          , see{" "}
          <Link href="/pricing" className={link}>
            every plan
          </Link>
          , or{" "}
          <Link href="/contact" className={link}>
            contact us
          </Link>{" "}
          about a payment.
        </span>
      </p>
    </>
  );
}
