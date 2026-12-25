"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { disconnectAccount, listConnectedAccounts, platformOf } from "@/server/repositories/accounts";
import { recordAudit } from "@/server/repositories/audit";
import { clearAnalyticsCache } from "@/server/services/analytics";
import { syncAccountMetrics, syncErrorMessage } from "@/server/services/analytics-sync";
import { clearInboxCache } from "@/server/services/inbox";
import { can } from "@/server/auth/access";
import { ForbiddenError, UnauthorizedError, authorize, type Authorized, type DemoViewer } from "@/server/auth/viewer";
import type { WorkspaceScope } from "@/server/db/scope";
import { config, flags } from "@/server/env";
import { safeErrorText } from "@/server/platforms/google-x-mapping";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import type { AccountId, ActionResult, ConnectedAccountView, Platform } from "@/lib/types";

/**
 * Account management for the signed-in user's own workspace. Each action
 * validates the account id, checks who is calling, and only ever finds,
 * syncs or removes accounts inside the caller's workspace (the repository
 * filters by it, so an id from another workspace is simply "not connected").
 * Demo viewers get `{ ok: true, demo: true }` and nothing changes.
 */

const INVALID_ID = "That account id isn't valid.";

/** `${platform}:${externalId}`, for one of the four platforms. */
const accountIdInput = z
  .string()
  .max(220)
  .regex(/^(instagram|facebook|youtube|x):[A-Za-z0-9_.-]{1,200}$/)
  .transform((value, ctx): { id: AccountId; platform: Platform } => {
    const platform = platformOf(value);
    if (!platform) {
      ctx.addIssue({ code: "custom", message: INVALID_ID });
      return z.NEVER;
    }
    return { id: value, platform };
  });

function demoMessage(viewer: DemoViewer): string {
  return viewer.reason === "visitor"
    ? "This is the demo, so nothing changed. Sign in to connect and manage your own accounts."
    : "This is the demo workspace, so nothing changed. Add your keys on the Setup page to connect real accounts.";
}

async function authorizeWrite(): Promise<Authorized | { error: string }> {
  try {
    return await authorize("workspace:write");
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) return { error: err.message };
    console.error("[accounts] could not check the session:", safeErrorText(err));
    return { error: "Couldn't check your sign-in. Please try again." };
  }
}

async function findConnected(scope: WorkspaceScope, id: AccountId, platform: Platform): Promise<ConnectedAccountView | null> {
  return (await listConnectedAccounts(scope, platform)).find((a) => a.id === id) ?? null;
}

function describe(account: ConnectedAccountView): string {
  const handle = account.handle ? (account.handle.startsWith("@") ? account.handle : `@${account.handle}`) : account.name;
  return `${PLATFORM_INFO[account.platform].name} account ${handle}`;
}

export async function disconnectAccountAction(accountId: unknown): Promise<ActionResult> {
  const input = accountIdInput.safeParse(accountId);
  if (!input.success) return { ok: false, error: INVALID_ID };
  const auth = await authorizeWrite();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (auth.demo) return { ok: true, demo: true, message: demoMessage(auth.viewer) };
  const { user, scope } = auth;
  const { id, platform } = input.data;

  try {
    const account = await findConnected(scope, id, platform);
    if (!account) return { ok: false, error: "That account isn't connected any more." };
    await disconnectAccount(scope, id);
    // Its conversations and numbers may still be cached in memory: drop them with the account.
    clearInboxCache(scope, id);
    clearAnalyticsCache(scope, id);
    await recordAudit("account.disconnect", { userId: user.userId, workspaceId: scope.workspaceId }, platform);
    revalidatePath("/", "layout");
    return { ok: true, demo: false, message: `Disconnected the ${describe(account)}.` };
  } catch (err) {
    const message = safeErrorText(err, "The database couldn't be reached.");
    console.error("[accounts] disconnect failed:", message);
    return { ok: false, error: `Couldn't disconnect: ${message}` };
  }
}

export async function syncAccountAction(accountId: unknown): Promise<ActionResult<{ days: number }>> {
  const input = accountIdInput.safeParse(accountId);
  if (!input.success) return { ok: false, error: INVALID_ID };
  const auth = await authorizeWrite();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (auth.demo) return { ok: true, demo: true, message: demoMessage(auth.viewer) };
  const { user, scope } = auth;
  const { id, platform } = input.data;
  // App keys and paid X reads are set on the Setup page, which only admins can open.
  const canSetup = can(user, "setup:view");

  let account: ConnectedAccountView | null;
  try {
    account = await findConnected(scope, id, platform);
  } catch (err) {
    return { ok: false, error: `Couldn't read the account: ${safeErrorText(err, "the database couldn't be reached.")}` };
  }
  if (!account) return { ok: false, error: "That account isn't connected any more." };
  const name = PLATFORM_INFO[platform].name;
  // Whether the app itself is configured for this platform, not whether this viewer is demo.
  if (!flags.platformApp(platform)) {
    return {
      ok: false,
      error: canSetup
        ? `The ${name} app keys are missing, so it can't be synced. See the Setup page.`
        : `${name} isn't available on this app right now, so it can't be synced.`,
    };
  }
  if (platform === "x" && !config().xEnableReads) {
    return {
      ok: false,
      error: canSetup
        ? "X charges for every post read (about $0.005 each), so X syncing is off. Set X_ENABLE_READS=true to turn it on."
        : "X charges for every post read, so X syncing is off on this app.",
    };
  }

  try {
    const { days } = await syncAccountMetrics(scope, id);
    revalidatePath("/", "layout");
    return {
      ok: true,
      demo: false,
      data: { days },
      message: days > 0 ? `Synced ${days} ${days === 1 ? "day" : "days"} for the ${describe(account)}.` : `The ${describe(account)} is up to date.`,
    };
  } catch (err) {
    // The sync records the error on the account; refresh so it shows.
    revalidatePath("/accounts");
    // Platform errors as they are (minus anything token-like); database or network trouble as a general line.
    return { ok: false, error: `${name} sync failed: ${safeErrorText(syncErrorMessage(err))}` };
  }
}
