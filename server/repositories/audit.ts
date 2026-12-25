import "server-only";
import { randomUUID } from "node:crypto";
import { defineCollection } from "../db/client";

/**
 * A security log: who signed in, connected or removed an account, published
 * or deleted a post, deleted a workspace. Kept 180 days. Never stores tokens,
 * post text or anything a platform returned; `detail` is a short summary.
 */
export type AuditEvent =
  | "auth.signin"
  | "auth.signin_denied"
  | "auth.signout"
  | "auth.signout_everywhere"
  | "account.connect"
  | "account.disconnect"
  | "post.publish"
  | "post.delete"
  | "workspace.rename"
  | "workspace.delete";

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
