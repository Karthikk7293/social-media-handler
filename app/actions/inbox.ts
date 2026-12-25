"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize, UnauthorizedError } from "@/server/auth/session";
import {
  ACCOUNT_ID_PATTERN,
  INBOX_ID_PATTERN,
  INBOX_KINDS,
  REPLY_TARGET_PATTERN,
  parseInboxId,
  platformOfId,
  replyLimit,
} from "@/lib/inbox/filter";
import {
  clearInboxCache,
  InboxInputError,
  replyToItem,
  safeErrorMessage,
  setReadState,
} from "@/server/services/inbox";
import { NotImplementedError, PlatformApiError } from "@/server/platforms/adapter";
import { PLATFORM_INFO, countChars } from "@/lib/platforms/meta";
import type { AccountId, ActionResult, InboxKind, InboxReply } from "@/lib/types";

/**
 * Inbox mutations. Every action checks the session first, validates its
 * input, and does nothing real for demo items: it answers
 * `{ ok: true, demo: true }` so the UI can say so.
 */

const DEMO_WORKSPACE = "This is the demo workspace, so nothing is saved or sent. Add your keys on the Setup page to go live.";

const itemId = z.string().regex(INBOX_ID_PATTERN, "That conversation id isn't valid.");

const markReadInput = z.object({
  ids: z.array(itemId).min(1, "Pick at least one conversation.").max(200, "Too many conversations at once (200 max)."),
  read: z.boolean(),
});

const replyInput = z
  .object({
    itemId,
    accountId: z.string().regex(ACCOUNT_ID_PATTERN, "That account id isn't valid."),
    kind: z.enum(INBOX_KINDS as [InboxKind, ...InboxKind[]]),
    replyTarget: z.string().regex(REPLY_TARGET_PATTERN, "That conversation can't be replied to."),
    // Hard cap before counting; the per-platform limit is checked below.
    text: z.string().max(20_000, "That reply is too long.").transform((t) => t.trim()),
  })
  .superRefine((value, ctx) => {
    const parsed = parseInboxId(value.itemId);
    if (!parsed) return;
    if (platformOfId(value.accountId) !== parsed.platform) {
      ctx.addIssue({ code: "custom", path: ["accountId"], message: "That account doesn't belong to this conversation's platform." });
      return;
    }
    if (value.text.length === 0) {
      ctx.addIssue({ code: "custom", path: ["text"], message: "Write a reply first." });
      return;
    }
    const limit = replyLimit(parsed.platform, value.kind);
    const used = countChars(parsed.platform, value.text);
    if (used > limit) {
      ctx.addIssue({
        code: "custom",
        path: ["text"],
        message: `${PLATFORM_INFO[parsed.platform].name} replies can be up to ${limit.toLocaleString("en")} characters; this one has ${used.toLocaleString("en")}.`,
      });
    }
  });

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Something in that request isn't valid.";
}

async function checkAuth(): Promise<{ demo: boolean } | { error: string }> {
  try {
    const { demo } = await authorize();
    return { demo };
  } catch (err) {
    if (err instanceof UnauthorizedError) return { error: err.message };
    throw err;
  }
}

/** Marks conversations read or unread. Only live items are saved. */
export async function markReadAction(ids: string[], read: boolean): Promise<ActionResult<{ saved: number }>> {
  const auth = await checkAuth();
  if ("error" in auth) return { ok: false, error: auth.error };

  const parsed = markReadInput.safeParse({ ids, read });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  if (auth.demo) return { ok: true, demo: true, message: DEMO_WORKSPACE };

  try {
    const { saved } = await setReadState(parsed.data.ids, parsed.data.read);
    if (saved === 0) {
      return { ok: true, demo: true, message: "These are demo items, so their read state isn't saved." };
    }
    revalidatePath("/inbox");
    return { ok: true, demo: false, data: { saved } };
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    console.error("[inbox] markRead failed", err);
    return { ok: false, error: "Couldn't save the read state. Try again." };
  }
}

export interface ReplyActionInput {
  itemId: string;
  /** The account the item belongs to (InboxItem.accountId); the reply goes out from it. */
  accountId: AccountId;
  kind: InboxKind;
  replyTarget: string;
  text: string;
}

/** Replies to a comment, message or mention on its platform, from the account it belongs to. */
export async function replyAction(input: ReplyActionInput): Promise<ActionResult<{ reply: InboxReply }>> {
  const auth = await checkAuth();
  if ("error" in auth) return { ok: false, error: auth.error };

  const parsed = replyInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const platform = parseInboxId(parsed.data.itemId)!.platform;
  const name = PLATFORM_INFO[platform].name;

  try {
    // Also checks the account is a connected one (live) or a demo one (demo), and sends nothing for demo items.
    const outcome = await replyToItem(parsed.data);
    if (outcome.demo && auth.demo) {
      return { ok: true, demo: true, message: `Demo: the reply wasn't sent to ${name}. ${DEMO_WORKSPACE}` };
    }
    if (outcome.demo) {
      const reason = outcome.reason.replace(/^Demo (data|numbers)\.\s*/i, "");
      return { ok: true, demo: true, message: `Demo: this ${name} item is sample data, so the reply wasn't sent. ${reason}`.trim() };
    }
    revalidatePath("/inbox");
    return { ok: true, demo: false, data: { reply: outcome.reply }, message: `Reply sent on ${name}.` };
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    if (err instanceof InboxInputError) return { ok: false, error: err.message };
    console.error(`[inbox] reply on ${platform} failed`, err);
    if (err instanceof PlatformApiError && err.authError) {
      return { ok: false, error: `${name} needs to be reconnected on the Accounts page before you can reply.` };
    }
    if (err instanceof PlatformApiError || err instanceof NotImplementedError) {
      return { ok: false, error: `${name} didn't accept the reply: ${safeErrorMessage(err, "unknown error")}` };
    }
    return { ok: false, error: `Couldn't send the reply to ${name}. Try again.` };
  }
}

/** Fetches every live platform again, skipping the short-lived cache. */
export async function refreshInboxAction(): Promise<ActionResult> {
  const auth = await checkAuth();
  if ("error" in auth) return { ok: false, error: auth.error };
  clearInboxCache();
  revalidatePath("/inbox");
  return { ok: true, demo: auth.demo };
}
