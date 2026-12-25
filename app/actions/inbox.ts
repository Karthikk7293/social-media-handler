"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize, ForbiddenError, UnauthorizedError, type Authorized, type DemoViewer, type Permission } from "@/server/auth/viewer";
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
  InboxInputError,
  logInboxError,
  refreshInbox,
  replyToItem,
  safeErrorMessage,
  setReadState,
} from "@/server/services/inbox";
import { NotImplementedError, PlatformApiError } from "@/server/platforms/adapter";
import { PLATFORM_INFO, countChars } from "@/lib/platforms/meta";
import type { AccountId, ActionResult, InboxKind, InboxReply } from "@/lib/types";

/**
 * Inbox mutations. Each one is a public endpoint: it checks who is calling
 * (authorize), validates its input, and only then acts, inside the caller's
 * own workspace. Demo viewers get `{ ok: true, demo: true }` and nothing is
 * saved or sent. Nothing returned carries tokens or raw platform payloads.
 */

/** Ids are `${platform}:${externalId}`, at most ~210 characters; checked for length before the pattern. */
const itemId = z.string().max(220, "That conversation id isn't valid.").regex(INBOX_ID_PATTERN, "That conversation id isn't valid.");

const markReadInput = z.object({
  ids: z.array(itemId).min(1, "Pick at least one conversation.").max(200, "Too many conversations at once (200 max)."),
  read: z.boolean(),
});

const replyInput = z
  .object({
    itemId,
    accountId: z.string().max(220, "That account id isn't valid.").regex(ACCOUNT_ID_PATTERN, "That account id isn't valid."),
    kind: z.enum(INBOX_KINDS as [InboxKind, ...InboxKind[]]),
    replyTarget: z.string().max(300, "That conversation can't be replied to.").regex(REPLY_TARGET_PATTERN, "That conversation can't be replied to."),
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

/** Why nothing was saved or sent, for a demo viewer. */
function demoNote(viewer: DemoViewer): string {
  return viewer.reason === "visitor"
    ? "This is the demo, so nothing is saved or sent. Sign in to use your own accounts."
    : "This is the demo workspace, so nothing is saved or sent. Add your keys on the Setup page to go live.";
}

/** authorize(), with "not signed in" and "not allowed" turned into an error the UI can show. */
async function checkAuth(permission: Permission): Promise<Authorized | { error: string }> {
  try {
    return await authorize(permission);
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) return { error: err.message };
    throw err;
  }
}

/** Marks conversations read or unread. Only items of the workspace's live accounts are saved. */
export async function markReadAction(ids: string[], read: boolean): Promise<ActionResult<{ saved: number }>> {
  const auth = await checkAuth("workspace:write");
  if ("error" in auth) return { ok: false, error: auth.error };

  const parsed = markReadInput.safeParse({ ids, read });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  if (auth.demo) return { ok: true, demo: true, message: demoNote(auth.viewer) };

  try {
    const { saved } = await setReadState(auth.scope, parsed.data.ids, parsed.data.read);
    if (saved === 0) {
      return { ok: true, demo: true, message: "These are demo items, so their read state isn't saved." };
    }
    revalidatePath("/inbox");
    return { ok: true, demo: false, data: { saved } };
  } catch (err) {
    logInboxError("saving read state failed", err);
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

/** Replies to a comment, message or mention on its platform, from the workspace account it belongs to. */
export async function replyAction(input: ReplyActionInput): Promise<ActionResult<{ reply: InboxReply }>> {
  const auth = await checkAuth("workspace:write");
  if ("error" in auth) return { ok: false, error: auth.error };

  const parsed = replyInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const platform = parseInboxId(parsed.data.itemId)!.platform;
  const name = PLATFORM_INFO[platform].name;

  if (auth.demo) {
    return { ok: true, demo: true, message: `Demo: the reply wasn't sent to ${name}. ${demoNote(auth.viewer)}` };
  }

  try {
    // Checks the account is one of this workspace's live accounts (or a demo
    // account for a platform that isn't live, where nothing is sent).
    const outcome = await replyToItem(auth.scope, parsed.data);
    if (outcome.demo) {
      const reason = outcome.reason.replace(/^(Demo (data|numbers)|Sample data)\.\s*/i, "");
      return { ok: true, demo: true, message: `Demo: this ${name} item is sample data, so the reply wasn't sent. ${reason}`.trim() };
    }
    revalidatePath("/inbox");
    return { ok: true, demo: false, data: { reply: outcome.reply }, message: `Reply sent on ${name}.` };
  } catch (err) {
    if (err instanceof InboxInputError) return { ok: false, error: err.message };
    logInboxError(`reply on ${platform} failed`, err);
    if (err instanceof PlatformApiError && err.authError) {
      return { ok: false, error: `${name} needs to be reconnected on the Accounts page before you can reply.` };
    }
    if (err instanceof PlatformApiError || err instanceof NotImplementedError) {
      return { ok: false, error: `${name} didn't accept the reply: ${safeErrorMessage(err, "unknown error")}` };
    }
    return { ok: false, error: `Couldn't send the reply to ${name}. Try again.` };
  }
}

/** Fetches the workspace's live accounts again, skipping the short-lived cache. */
export async function refreshInboxAction(): Promise<ActionResult> {
  const auth = await checkAuth("workspace:read");
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!auth.demo) refreshInbox(auth.scope);
  revalidatePath("/inbox");
  return { ok: true, demo: auth.demo };
}
