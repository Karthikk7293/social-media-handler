import "server-only";
import { createHash } from "node:crypto";
import { authorize } from "../auth/viewer";
import { config } from "../env";
import {
  countAttemptsSince,
  deleteSignupByEmail,
  listSignups,
  recordAttempt,
  upsertSignup,
} from "../repositories/waitlist";
import {
  echoValues,
  isHoneypotHit,
  isRateLimited,
  rateLimitWindowStart,
  validateSignup,
  type SignupFieldErrors,
  type SignupRaw,
  type SignupValues,
} from "../../lib/waitlist-schema";

/**
 * The early-access list. Joining never grants access: sign-in is invite-only
 * (ADMIN_EMAILS and ALLOWED_EMAILS), and this is only a list of people to
 * email when accounts open. The form is public; reading the list is for
 * admins only.
 *
 * Saved only when MONGODB_URI is set. Otherwise every valid sign-up answers
 * `{ ok: true, demo: true }` and nothing is stored.
 */

export function waitlistEnabled(): boolean {
  return Boolean(config().mongoUri);
}

/**
 * SHA-256 of the IP address, salted with AUTH_SECRET when it's set so the
 * hash can't be reversed by hashing every IPv4 address. The raw IP is never
 * stored.
 */
function hashIp(ip: string): string {
  const salt = config().authSecret ?? "social-media-handler:waitlist";
  return createHash("sha256").update(`${salt}\u0000${ip}`).digest("hex");
}

/** Error name and code only: Mongo's messages can include the email address. */
function errorSummary(err: unknown): string {
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    return code === undefined ? err.name : `${err.name} (code ${String(code)})`;
  }
  return "unknown error";
}

export type JoinResult =
  | { ok: true; demo: boolean }
  | { ok: false; reason: "invalid"; fieldErrors: SignupFieldErrors; values: SignupValues }
  | { ok: false; reason: "rate_limited" | "unavailable"; values: SignupValues };

/**
 * Adds someone to the list, or updates their details if the address is
 * already on it. The answer is the same either way, so nobody can use the
 * form to find out who signed up.
 */
export async function joinWaitlist(raw: SignupRaw, ip: string | null, now: Date = new Date()): Promise<JoinResult> {
  if (isHoneypotHit(raw)) return { ok: true, demo: !waitlistEnabled() };

  const parsed = validateSignup(raw);
  if (!parsed.ok) return { ok: false, reason: "invalid", fieldErrors: parsed.fieldErrors, values: parsed.values };
  if (!waitlistEnabled()) return { ok: true, demo: true };

  try {
    // Without an IP (not behind Vercel or a proxy that sets one) there's nothing to key the limit on.
    if (ip) {
      const ipHash = hashIp(ip);
      const recent = await countAttemptsSince(ipHash, rateLimitWindowStart(now));
      if (isRateLimited(recent)) return { ok: false, reason: "rate_limited", values: echoValues(raw) };
      await recordAttempt(ipHash, now);
    }
    await upsertSignup(parsed.data, now);
    return { ok: true, demo: false };
  } catch (err) {
    console.error("[waitlist] couldn't save a sign-up:", errorSummary(err));
    return { ok: false, reason: "unavailable", values: echoValues(raw) };
  }
}

/**
 * Takes an address off the list. Only for the address's owner deleting their
 * own account (the caller passes the signed-in user's email, never input).
 * Best effort: a failure is logged without the address.
 */
export async function forgetWaitlistEmail(email: string): Promise<void> {
  if (!waitlistEnabled()) return;
  try {
    await deleteSignupByEmail(email);
  } catch (err) {
    console.error("[waitlist] couldn't remove a sign-up:", errorSummary(err));
  }
}

/* -------------------------------------------------------------- admin view */

export interface WaitlistEntry {
  id: string;
  email: string;
  name: string;
  company: string | null;
  accounts: string;
  plan: string;
  submissions: number;
  createdAt: string;
  updatedAt: string;
}

export interface WaitlistOverview {
  entries: WaitlistEntry[];
  total: number;
  byPlan: Record<string, number>;
}

/**
 * The newest sign-ups and a count per plan: other people's names and emails,
 * so admins only. Checks that itself, so a page that forgets can't leak the
 * list (throws UnauthorizedError / ForbiddenError).
 */
export async function listWaitlist(limit = 500): Promise<WaitlistOverview> {
  await authorize("signups:view");
  const { docs, total, byPlan } = await listSignups(limit);
  return {
    entries: docs.map((d) => ({
      id: String(d._id),
      email: d.email,
      name: d.name,
      company: d.company ?? null,
      accounts: d.accounts,
      plan: d.plan,
      submissions: d.submissions ?? 1,
      createdAt: d.createdAt.toISOString(),
      updatedAt: (d.updatedAt ?? d.createdAt).toISOString(),
    })),
    total,
    byPlan: Object.fromEntries(byPlan.map((g) => [g._id ?? "unknown", g.n])),
  };
}
