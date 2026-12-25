"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ForbiddenError, UnauthorizedError, authorize, type Authorized } from "@/server/auth/viewer";
import { PAYMENT_ID, SUBSCRIPTION_ID } from "@/server/billing/state";
import { cancelAtPeriodEnd, confirmCheckout, startCheckout } from "@/server/services/billing";
import type { CheckoutOptions } from "@/lib/billing";
import type { ActionResult } from "@/lib/types";

/**
 * The Billing page's mutations, for the caller's own workspace only (the
 * scope comes from the session). The browser chooses monthly or yearly and
 * passes back what Checkout returned; the plan, the amount and the
 * subscription it must match are all decided on the server.
 */

async function authorizeWrite(): Promise<Authorized | { error: string }> {
  try {
    return await authorize("workspace:write");
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) return { error: err.message };
    throw err;
  }
}

function failed(what: string, err: unknown, error: string): { ok: false; error: string } {
  console.error(`[billing] ${what} failed:`, err instanceof Error ? err.name : "unknown error");
  return { ok: false, error };
}

const intervalInput = z.enum(["monthly", "yearly"]);

/** Upgrade: creates the subscription and returns Checkout's options. */
export async function startCheckoutAction(interval: unknown): Promise<ActionResult<CheckoutOptions>> {
  const parsed = intervalInput.safeParse(interval);
  if (!parsed.success) return { ok: false, error: "Choose monthly or yearly billing." };
  const auth = await authorizeWrite();
  if ("error" in auth) return { ok: false, error: auth.error };
  try {
    return await startCheckout(auth, parsed.data);
  } catch (err) {
    return failed("starting checkout", err, "Couldn't start the checkout. Nothing was charged; please try again.");
  }
}

const checkoutSuccess = z.object({
  razorpay_payment_id: z.string().regex(PAYMENT_ID),
  razorpay_subscription_id: z.string().regex(SUBSCRIPTION_ID),
  razorpay_signature: z.string().regex(/^[0-9a-f]{64}$/),
});

/** Checkout's success handler: the server verifies the signature before anything changes. */
export async function confirmCheckoutAction(response: unknown): Promise<ActionResult> {
  const parsed = checkoutSuccess.safeParse(response);
  if (!parsed.success) return { ok: false, error: "Checkout's reply wasn't complete. If you were charged, your plan updates within a few minutes." };
  const auth = await authorizeWrite();
  if ("error" in auth) return { ok: false, error: auth.error };
  try {
    const result = await confirmCheckout(auth, {
      paymentId: parsed.data.razorpay_payment_id,
      subscriptionId: parsed.data.razorpay_subscription_id,
      signature: parsed.data.razorpay_signature,
    });
    revalidatePath("/billing");
    return result;
  } catch (err) {
    return failed("confirming checkout", err, "We couldn't confirm the payment just now. If you were charged, your plan updates within a few minutes.");
  }
}

/** Cancel: Pro stays until the end of the period already paid for, then ends. */
export async function cancelSubscriptionAction(): Promise<ActionResult<{ until: string | null }>> {
  const auth = await authorizeWrite();
  if ("error" in auth) return { ok: false, error: auth.error };
  try {
    const result = await cancelAtPeriodEnd(auth);
    revalidatePath("/billing");
    return result;
  } catch (err) {
    return failed("cancelling", err, "Couldn't cancel just now. Please try again in a minute.");
  }
}
