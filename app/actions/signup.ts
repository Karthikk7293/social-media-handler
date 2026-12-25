"use server";

import { headers } from "next/headers";
import { joinWaitlist } from "@/server/services/waitlist";
import { clientIpFrom, normalizeEmail, readSignupForm, type SignupState } from "@/lib/waitlist-schema";

/**
 * The early-access form (/signup). Public on purpose: anyone can join the
 * list, and joining never grants access to the workspace. Validation, the
 * honeypot and rate limiting live in server/services/waitlist.ts.
 */
export async function joinWaitlistAction(_previous: SignupState, formData: FormData): Promise<SignupState> {
  const raw = readSignupForm(formData);
  const ip = clientIpFrom(await headers());
  const result = await joinWaitlist(raw, ip);

  if (result.ok) return { ok: true, demo: result.demo, email: normalizeEmail(raw.email).slice(0, 254) };

  switch (result.reason) {
    case "invalid":
      return { ok: false, error: "Check the highlighted fields and try again.", fieldErrors: result.fieldErrors, values: result.values };
    case "rate_limited":
      return {
        ok: false,
        error: "There have been a lot of sign-ups from your network in the last hour. Please try again later.",
        fieldErrors: {},
        values: result.values,
      };
    case "unavailable":
      return {
        ok: false,
        error: "We couldn't save that just now. Please try again in a minute.",
        fieldErrors: {},
        values: result.values,
      };
  }
}
