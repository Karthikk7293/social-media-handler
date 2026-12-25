import { NextResponse } from "next/server";
import { flags } from "@/server/env";
import { processRazorpayWebhook } from "@/server/services/billing";

export const maxDuration = 30;

/** Razorpay's events are small; anything far bigger isn't one. */
const MAX_BODY_BYTES = 256 * 1024;

/**
 * Razorpay calls this for subscription events and failed payments
 * (Razorpay dashboard → Webhooks; the Setup page lists the events). The
 * signature (X-Razorpay-Signature, HMAC-SHA256 of the raw body with
 * RAZORPAY_WEBHOOK_SECRET) is checked on the body exactly as received,
 * before anything is parsed; a bad one is answered 400 with no detail.
 *
 * Every event handled, ignored or seen before (x-razorpay-event-id) is
 * answered 200, so Razorpay doesn't retry it. Only a temporary failure
 * (database unreachable) is a 5xx, which Razorpay retries for 24 hours.
 * Steps: server/billing/webhook.ts.
 */
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return new Response(null, { status: 400 });
  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_BYTES) return new Response(null, { status: 400 });

  // Without sign-in and the database there are no workspaces to update: let Razorpay retry later.
  if (!flags.live()) return new Response(null, { status: 503 });

  let outcome;
  try {
    outcome = await processRazorpayWebhook({
      rawBody,
      signature: request.headers.get("x-razorpay-signature"),
      eventId: request.headers.get("x-razorpay-event-id"),
    });
  } catch (err) {
    console.error("[api/billing/webhook] temporary failure:", err instanceof Error ? err.name : "unknown error");
    return new Response(null, { status: 503 });
  }

  if (outcome.status === 400) return new Response(null, { status: 400 });
  if (outcome.status === 500) {
    console.error("[api/billing/webhook] temporary failure:", outcome.error instanceof Error ? outcome.error.name : "unknown error");
    return new Response(null, { status: 503 });
  }
  return NextResponse.json({ ok: true, result: outcome.note });
}
