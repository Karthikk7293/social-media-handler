import "server-only";
import { randomUUID } from "node:crypto";
import { defineCollection } from "../db/client";

/**
 * A security log: who signed up, confirmed an email, signed in (or was
 * refused), reset or changed a password, linked Google, connected or removed
 * an account, published or deleted a post, deleted a workspace, and what
 * happened to its Pro subscription. Kept 180 days. Never stores passwords,
 * tokens, email addresses, post text, payment details or anything a platform
 * returned; `detail` is a short summary (for billing: Razorpay ids and
 * statuses).
 */
export type AuditEvent =
  | "auth.signin"
  | "auth.signin_denied"
  | "auth.signout"
  | "auth.signout_everywhere"
  /** An email-and-password sign-up created an (unconfirmed) account. */
  | "auth.signup"
  | "auth.email_verified"
  /** Password sign-in refused: the reason, and the user id only when the account exists. Never the email. */
  | "auth.password_denied"
  | "auth.password_reset"
  | "auth.password_changed"
  /** Google was linked to a password account, or took over an unconfirmed one (detail says which). */
  | "auth.account_linked"
  | "account.connect"
  | "account.disconnect"
  | "post.publish"
  | "post.delete"
  | "workspace.rename"
  | "workspace.delete"
  | "billing.checkout"
  | "billing.cancel"
  | "billing.webhook"
  | "billing.payment_failed";

interface AuditDoc {
  _id: string;
  at: Date;
  event: AuditEvent;
  userId: string | null;
  workspaceId: string | null;
  detail: string | null;
}

const RETENTION_DAYS = 180;

const auditLog = defineCollection<AuditDoc>("audit_log", [
  { key: { at: 1 }, name: "ttl", expireAfterSeconds: RETENTION_DAYS * 86_400 },
  { key: { workspaceId: 1, at: -1 }, name: "workspace_at" },
]);

/** Best effort: a failed log write never fails the action it describes. */
export async function recordAudit(
  event: AuditEvent,
  who: { userId?: string | null; workspaceId?: string | null },
  detail?: string,
): Promise<void> {
  try {
    await (await auditLog()).insertOne({
      _id: randomUUID(),
      at: new Date(),
      event,
      userId: who.userId ?? null,
      workspaceId: who.workspaceId ?? null,
      detail: detail ? detail.slice(0, 200) : null,
    });
  } catch (err) {
    console.error(`[audit] could not record ${event}:`, err instanceof Error ? err.message : err);
  }
}
