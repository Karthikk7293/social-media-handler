import "server-only";
import { requirePermission, requireUser, scopeOf, type Authorized } from "../auth/viewer";
import { NOTES_SOURCE, TOTAL_COUNT, availableIntervals, planIdFor } from "../billing/config";
import { RazorpayError, cancelSubscription, createSubscription, fetchPlan, fetchSubscription, subscriptionIdForInvoice } from "../billing/razorpay";
import { verifySubscriptionPayment } from "../billing/signature";
import { billingViewOf, stateFromSnapshot, type BillingState, type SubscriptionSnapshot } from "../billing/state";
import { handleWebhook, type WebhookOutcome, type WebhookRequest } from "../billing/webhook";
import { trustedScope, type WorkspaceScope } from "../db/scope";
import { config, flags, razorpayKeyMode } from "../env";
import { recordAudit } from "../repositories/audit";
import {
  applyWebhookState,
  claimBillingEvent,
  deleteWorkspaceBilling,
  findBillingBySubscriptionForWebhook,
  getBilling,
  releaseBillingEvent,
  saveCreatedSubscription,
  saveSubscriptionState,
  type BillingRecord,
} from "../repositories/billing";
import { getWorkspace } from "../repositories/workspaces";
import {
  BILLING_INTERVALS,
  INTERVAL_LABELS,
  canCancel,
  canStartCheckout,
  planForStatus,
  proPriceOptions,
  type BillingInterval,
  type BillingStatus,
  type BillingView,
  type CheckoutOptions,
} from "../../lib/billing";
import { SITE_NAME } from "../../lib/site";
import type { ActionResult } from "../../lib/types";

/**
 * Pro billing through Razorpay Subscriptions, for the signed-in user's own
 * workspace. The plan, and so the amount, is chosen here from the server's
 * configuration; the browser only says monthly or yearly. The webhook
 * (app/api/billing/webhook) is the source of truth for every later change.
 */

const PAYMENTS_OFF = "Payments aren't switched on yet, so nothing can be charged.";
const BRAND_COLOR = "#2370cd";

/** Razorpay could still charge these, so account deletion cancels them first. */
const CHARGEABLE: readonly BillingStatus[] = ["authenticated", "active", "pending", "halted", "paused"];

export interface BillingOverview {
  view: BillingView;
  payments: {
    /** Upgrade and Cancel work (flags.payments()). */
    enabled: boolean;
    /** Razorpay test keys: nothing is really charged. */
    testMode: boolean;
    /** Billing periods offered. Both while payments are off, so the page still shows the choice. */
    intervals: BillingInterval[];
  };
}

/** The Billing page's data. Anyone but a signed-in user sees the interactive demo instead. */
export async function getBillingOverview(): Promise<BillingOverview> {
  const user = await requireUser();
  const mode = razorpayKeyMode();
  const record = await getBilling(scopeOf(user));
  const enabled = flags.payments();
  return {
    view: billingViewOf(record, mode),
    payments: {
      enabled,
      testMode: mode === "test",
      intervals: enabled ? availableIntervals(config().razorpayPlans) : [...BILLING_INTERVALS],
    },
  };
}

function logFailure(what: string, err: unknown) {
  const detail = err instanceof RazorpayError ? `${err.status} ${err.code ?? ""}`.trim() : err instanceof Error ? err.name : "unknown error";
  console.error(`[billing] ${what}:`, detail);
}

/** The stored record if it was made with the current keys' mode (test or live), else null. */
function currentRecord(record: BillingRecord | null): BillingRecord | null {
  const mode = razorpayKeyMode();
  return record && record.mode === mode ? record : null;
}

/**
 * Creates (or reuses an unfinished) subscription for the chosen billing
 * period and returns what Checkout needs to collect the first payment.
 */
export async function startCheckout(auth: Authorized, interval: BillingInterval): Promise<ActionResult<CheckoutOptions>> {
  const mode = razorpayKeyMode();
  if (!flags.payments() || !mode) return { ok: false, error: PAYMENTS_OFF };
  const c = config();
  const planId = planIdFor(interval, c.razorpayPlans);
  if (!planId) return { ok: false, error: "That billing period isn't offered. Pick the other one." };

  const { scope, user } = auth;
  const record = await getBilling(scope);
  const current = currentRecord(record);
  if (!canStartCheckout(billingViewOf(record, mode))) return { ok: false, error: "Your workspace is already on Pro." };

  let subscriptionId: string | null = null;

  // Reuse an unfinished checkout for the same plan instead of leaving a trail of unpaid subscriptions.
  if (current?.subscriptionId && current.status === "created" && current.razorpayPlanId === planId) {
    try {
      const latest = await fetchSubscription(current.subscriptionId);
      if (latest.status === "created") subscriptionId = latest.id;
      else if (planForStatus(latest.status) === "pro") {
        // It was paid; the webhook just hasn't arrived yet.
        await saveSubscriptionState(scope, latest.id, stateFromSnapshot(latest, current, c.razorpayPlans));
        return { ok: false, error: "That payment already went through, so you're on Pro. Refresh the page to see it." };
      }
    } catch (err) {
      logFailure("could not check the unfinished checkout", err);
    }
  }

  if (!subscriptionId) {
    let created: SubscriptionSnapshot;
    try {
      created = await createSubscription({
        planId,
        totalCount: TOTAL_COUNT[interval],
        notes: { workspaceId: scope.workspaceId, source: NOTES_SOURCE, mode },
      });
    } catch (err) {
      logFailure("could not create a subscription", err);
      return { ok: false, error: "Razorpay couldn't start the checkout. Please try again in a minute." };
    }
    const saved = await saveCreatedSubscription(scope, {
      previous: record?.subscriptionId ?? null,
      mode,
      subscriptionId: created.id,
      razorpayPlanId: planId,
      interval,
    });
    if (!saved) return { ok: false, error: "Your plan changed while the checkout was starting. Refresh the page and try again." };
    subscriptionId = created.id;
    await recordAudit("billing.checkout", { userId: user.userId, workspaceId: user.workspaceId }, `started ${created.id} (${interval}, ${mode})`);

    // A halted or paused subscription it replaces mustn't be able to charge again.
    if (current?.subscriptionId && (current.status === "halted" || current.status === "paused")) {
      await cancelSubscription(current.subscriptionId, false).catch((err) => logFailure("could not cancel the replaced subscription", err));
    }
  }

  const price = proPriceOptions()?.[interval];
  return {
    ok: true,
    demo: false,
    data: {
      key: c.razorpayKeyId as string,
      subscription_id: subscriptionId,
      name: SITE_NAME,
      description: `Pro, ${INTERVAL_LABELS[interval].toLowerCase()}${price ? `: ${price.label}` : ""}`,
      prefill: { name: user.name ?? undefined, email: user.email },
      theme: { color: BRAND_COLOR },
    },
  };
}

/**
 * Checkout said the first payment went through. Trust it only if the
 * signature verifies against the subscription this workspace has on record;
 * then save the subscription's state as Razorpay reports it.
 */
export async function confirmCheckout(
  auth: Authorized,
  input: { paymentId: string; subscriptionId: string; signature: string },
): Promise<ActionResult> {
  if (!flags.payments()) return { ok: false, error: PAYMENTS_OFF };
  const c = config();
  const { scope, user } = auth;
  const record = currentRecord(await getBilling(scope));
  const notMatched =
    "We couldn't match this payment to your checkout. If you were charged, your plan updates within a few minutes; if it doesn't, contact us.";
  if (!record?.subscriptionId || record.subscriptionId !== input.subscriptionId) return { ok: false, error: notMatched };

  const verified = verifySubscriptionPayment({
    paymentId: input.paymentId,
    subscriptionId: record.subscriptionId,
    signature: input.signature,
    keySecret: c.razorpayKeySecret,
  });
  if (!verified) {
    console.warn("[billing] a checkout signature didn't verify");
    return { ok: false, error: notMatched };
  }

  let state: BillingState;
  try {
    const latest = await fetchSubscription(record.subscriptionId);
    // Razorpay can lag a moment behind Checkout: a verified payment means at least authorised.
    state = stateFromSnapshot(latest.status === "created" ? { ...latest, status: "authenticated" } : latest, record, c.razorpayPlans);
  } catch (err) {
    logFailure("could not fetch the paid subscription", err);
    state = stateFromSnapshot(
      { id: record.subscriptionId, planId: record.razorpayPlanId, status: "authenticated", currentEnd: null, notes: {} },
      record,
      c.razorpayPlans,
    );
  }
  await saveSubscriptionState(scope, record.subscriptionId, state);
  await recordAudit(
    "billing.checkout",
    { userId: user.userId, workspaceId: user.workspaceId },
    `paid ${input.paymentId} for ${record.subscriptionId}: ${state.status}`,
  );
  return { ok: true, demo: false, message: "Payment received. You're on Pro." };
}

/**
 * Cancels Pro at the end of the period already paid for: nothing more is
 * charged, and Pro stays until then. One that hasn't started a billing
 * cycle yet (only authorised) is cancelled straight away.
 */
export async function cancelAtPeriodEnd(auth: Authorized): Promise<ActionResult<{ until: string | null }>> {
  if (!flags.payments()) return { ok: false, error: PAYMENTS_OFF };
  const c = config();
  const { scope, user } = auth;
  const record = currentRecord(await getBilling(scope));
  if (!record?.subscriptionId || !canCancel(billingViewOf(record, razorpayKeyMode()))) {
    return { ok: false, error: "There's no Pro subscription to cancel." };
  }

  const atCycleEnd = record.status !== "authenticated";
  let latest: SubscriptionSnapshot;
  try {
    latest = await cancelSubscription(record.subscriptionId, atCycleEnd);
  } catch (err) {
    logFailure("could not cancel", err);
    const busy = err instanceof RazorpayError && /in progress/i.test(err.description ?? "");
    return {
      ok: false,
      error: busy
        ? "Razorpay is still busy with this subscription. Please try again in a few seconds."
        : "Razorpay couldn't cancel it just now. Please try again in a minute, or contact us.",
    };
  }

  const state = stateFromSnapshot(latest, record, c.razorpayPlans);
  // At the cycle end Razorpay keeps it active until the paid period ends: remember that it won't renew.
  if (atCycleEnd && state.plan === "pro") state.cancelAtPeriodEnd = true;
  await saveSubscriptionState(scope, record.subscriptionId, state);
  await recordAudit(
    "billing.cancel",
    { userId: user.userId, workspaceId: user.workspaceId },
    `${record.subscriptionId} ${atCycleEnd ? "at the period end" : "now"}: ${state.status}`,
  );
  return { ok: true, demo: false, data: { until: state.plan === "pro" && state.currentPeriodEnd ? state.currentPeriodEnd.toISOString() : null } };
}

/**
 * Account deletion, before any data goes: cancels the workspace's
 * subscription straight away so Razorpay never charges a deleted account,
 * then removes the billing record. Best effort: a failed cancel is logged
 * (with the subscription id, for the owner to cancel in the Razorpay
 * dashboard) and doesn't stop the deletion.
 */
export async function endBillingForDeletedWorkspace(scope: WorkspaceScope, userId: string): Promise<void> {
  let record: BillingRecord | null = null;
  try {
    record = await getBilling(scope);
  } catch (err) {
    logFailure("could not read billing before deletion", err);
  }
  const c = config();
  if (record?.subscriptionId && CHARGEABLE.includes(record.status)) {
    const who = { userId, workspaceId: scope.workspaceId };
    if (razorpayKeyMode() === record.mode && c.razorpayKeySecret) {
      try {
        await cancelSubscription(record.subscriptionId, false);
        await recordAudit("billing.cancel", who, `${record.subscriptionId} now: account deleted`);
      } catch (err) {
        logFailure("could not cancel on account deletion", err);
        await recordAudit("billing.cancel", who, `FAILED for ${record.subscriptionId} on account deletion: cancel it in the Razorpay dashboard`);
      }
    } else if (record.mode === "live") {
      // Live subscription, but the live keys are gone: nothing here can cancel it.
      await recordAudit("billing.cancel", who, `NOT cancelled ${record.subscriptionId} on account deletion (no live keys): cancel it in the Razorpay dashboard`);
    }
  }
  await deleteWorkspaceBilling(scope);
}

/** The Razorpay webhook (app/api/billing/webhook). See server/billing/webhook.ts for the steps. */
export async function processRazorpayWebhook(request: WebhookRequest): Promise<WebhookOutcome> {
  const c = config();
  return handleWebhook(
    {
      webhookSecret: c.razorpayWebhookSecret,
      mode: razorpayKeyMode(),
      plans: c.razorpayPlans,
      claimEvent: claimBillingEvent,
      releaseEvent: releaseBillingEvent,
      findBySubscription: async (subscriptionId) => (await findBillingBySubscriptionForWebhook(subscriptionId))?.record ?? null,
      // Only reached for a subscription this app created (its notes name the workspace; the payload is signed).
      findWorkspace: async (workspaceId) => {
        const scope = trustedScope(workspaceId);
        const [workspace, billing] = await Promise.all([getWorkspace(scope), getBilling(scope)]);
        return { exists: workspace !== null, billing };
      },
      applyState: (workspaceId, change) => applyWebhookState(trustedScope(workspaceId), change),
      subscriptionForInvoice: async (invoiceId) =>
        c.razorpayKeyId && c.razorpayKeySecret ? subscriptionIdForInvoice(invoiceId, 3_000) : null,
      audit: (kind, workspaceId, detail) => recordAudit(kind, { workspaceId }, detail),
    },
    request,
  );
}

/**
 * For the Setup page (admins): whether each configured Razorpay plan charges
 * what lib/pricing.ts shows. Also catches wrong keys. Messages only, no values.
 */
export async function checkPlanPrices(): Promise<string[]> {
  await requirePermission("setup:view");
  const c = config();
  if (!c.razorpayKeyId || !c.razorpayKeySecret) return [];
  const prices = proPriceOptions();
  const problems: string[] = [];
  await Promise.all(
    BILLING_INTERVALS.map(async (interval) => {
      const planId = c.razorpayPlans[interval];
      if (!planId || !prices) return;
      const name = interval === "monthly" ? "RAZORPAY_PLAN_PRO_MONTHLY" : "RAZORPAY_PLAN_PRO_YEARLY";
      try {
        const plan = await fetchPlan(planId);
        const period = interval === "monthly" ? "monthly" : "yearly";
        const want = prices[interval];
        if (!plan) problems.push(`${name}: Razorpay returned a plan this page can't read.`);
        else if (plan.currency !== "INR" || plan.amount !== want.amount * 100 || plan.period !== period || plan.interval !== 1) {
          problems.push(`${name} isn't ${want.label} (every 1 ${period === "monthly" ? "month" : "year"}, INR), the price the app shows.`);
        }
      } catch (err) {
        problems.push(
          err instanceof RazorpayError
            ? `${name}: Razorpay answered ${err.status}${err.code ? ` (${err.code})` : ""}. Check the plan id and that it was made with the same test or live keys.`
            : `${name}: couldn't reach Razorpay to check the plan.`,
        );
      }
    }),
  );
  return problems;
}
