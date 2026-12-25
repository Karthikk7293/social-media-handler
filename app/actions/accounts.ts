"use server";

import { revalidatePath } from "next/cache";
import { disconnectAccount, listConnectedAccounts, platformOf } from "@/server/repositories/accounts";
import { syncAccountMetrics } from "@/server/services/analytics-sync";
import { UnauthorizedError, authorize } from "@/server/auth/session";
import { config, flags } from "@/server/env";
import { safeErrorText } from "@/server/platforms/google-x-mapping";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import type { AccountId, ActionResult, ConnectedAccountView } from "@/lib/types";

/**
 * Account management. Each action checks the session, validates the account
 * id and that the account is really connected, and does nothing in the demo
 * workspace (answering `{ ok: true, demo: true }` so the UI can say so).
 */

const ACCOUNT_ID = /^(instagram|facebook|youtube|x):[A-Za-z0-9_.-]{1,200}$/;

const DEMO_MESSAGE = "This is the demo workspace, so nothing changed. Add your keys on the Setup page to connect real accounts.";

async function checkAuth(): Promise<{ demo: boolean } | { error: string }> {
  try {
    const { demo } = await authorize();
    return { demo };
  } catch (err) {
    if (err instanceof UnauthorizedError) return { error: err.message };
    throw err;
  }
}

function validId(value: unknown): value is AccountId {
  return typeof value === "string" && ACCOUNT_ID.test(value) && platformOf(value) !== null;
}

async function findConnected(accountId: AccountId): Promise<ConnectedAccountView | null> {
  const platform = platformOf(accountId);
  if (!platform) return null;
  return (await listConnectedAccounts(platform)).find((a) => a.id === accountId) ?? null;
}

function describe(account: ConnectedAccountView): string {
  const handle = account.handle ? (account.handle.startsWith("@") ? account.handle : `@${account.handle}`) : account.name;
  return `${PLATFORM_INFO[account.platform].name} account ${handle}`;
}

export async function disconnectAccountAction(accountId: unknown): Promise<ActionResult> {
  if (!validId(accountId)) return { ok: false, error: "That account id isn't valid." };
  const auth = await checkAuth();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (auth.demo) return { ok: true, demo: true, message: DEMO_MESSAGE };

  try {
    const account = await findConnected(accountId);
    if (!account) return { ok: false, error: "That account isn't connected any more." };
    await disconnectAccount(accountId);
    revalidatePath("/", "layout");
    return { ok: true, demo: false, message: `Disconnected the ${describe(account)}.` };
  } catch (err) {
    const message = safeErrorText(err, "The database couldn't be reached.");
    console.error("[accounts] disconnect failed:", message);
    return { ok: false, error: `Couldn't disconnect: ${message}` };
  }
}

export async function syncAccountAction(accountId: unknown): Promise<ActionResult<{ days: number }>> {
  if (!validId(accountId)) return { ok: false, error: "That account id isn't valid." };
  const auth = await checkAuth();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (auth.demo) return { ok: true, demo: true, message: DEMO_MESSAGE };

  let account: ConnectedAccountView | null;
  try {
    account = await findConnected(accountId);
  } catch (err) {
    return { ok: false, error: `Couldn't read the account: ${safeErrorText(err, "the database couldn't be reached.")}` };
  }
  if (!account) return { ok: false, error: "That account isn't connected any more." };
  const name = PLATFORM_INFO[account.platform].name;
  if (!flags.platformApp(account.platform)) {
    return { ok: false, error: `The ${name} app keys are missing, so it can't be synced. See the Setup page.` };
  }
  if (account.platform === "x" && !config().xEnableReads) {
    return {
      ok: false,
      error: "X charges for every post read (about $0.005 each), so X syncing is off. Set X_ENABLE_READS=true to turn it on.",
    };
  }

  try {
    const { days } = await syncAccountMetrics(accountId);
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
    return { ok: false, error: `${name} sync failed: ${safeErrorText(err)}` };
  }
}
