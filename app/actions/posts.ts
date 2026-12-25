"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize, ForbiddenError, UnauthorizedError, type Authorized } from "@/server/auth/viewer";
import type { WorkspaceScope } from "@/server/db/scope";
import { flags } from "@/server/env";
import { isOwnMediaItem } from "@/server/services/media";
import { demoAccountById } from "@/server/demo/workspace";
import { listConnectedAccounts } from "@/server/repositories/accounts";
import { recordAudit } from "@/server/repositories/audit";
import { PLATFORM_INFO, PLATFORMS } from "@/lib/platforms/meta";
import { publishPost } from "@/server/services/publishing";
import { POST_FORMATS, supportsFormat } from "@/lib/posts/formats";
import { cancelPublish, schedulePublish } from "@/server/services/scheduler";
import {
  createPost,
  deletePostUnlessPublishing,
  EDITABLE_STATUSES,
  getPostDoc,
  setQstashMessageId,
  updateEditablePost,
  type PostContent,
} from "@/server/repositories/posts";
import { platformsOfAccounts } from "@/lib/posts/targets";
import { MAX_MEDIA_ITEMS, MAX_TEXT_CHARS, validatePost, type ValidationIntent } from "@/lib/posts/validate";
import type { AccountId, ActionResult, ConnectedAccountView, Platform, PlatformResult, PostStatus } from "@/lib/types";

/**
 * Publishing actions: save, schedule, publish, reschedule, delete, duplicate.
 * Each one is a public endpoint, so each checks for itself: it validates its
 * input, authorizes "workspace:write", and for a demo viewer returns a
 * simulated result without saving anything. For a signed-in user every read
 * and write goes through their workspace scope, so a post or account id
 * from another workspace finds nothing.
 */

export type PostActionData = { id: string; status: PostStatus };
export type PostActionResult = ActionResult<PostActionData>;

const DEMO_MESSAGE = "Demo mode — not saved";

/* ---------- Input schemas ---------- */

const idSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9-]+$/, "Invalid post id");
const platformSchema = z.enum(PLATFORMS as [Platform, ...Platform[]]);
const accountIdSchema = z.string().max(200).regex(/^(instagram|facebook|youtube|x):[^\s:][^\s]*$/, "Invalid account id");
/** Most target accounts one post may have. */
const MAX_TARGETS = 25;

const mediaSchema = z
  .object({
    url: z.string().min(1).max(2048),
    publicId: z.string().max(512).nullable(),
    type: z.enum(["image", "video"]),
    width: z.number().int().positive().max(20_000).nullable(),
    height: z.number().int().positive().max(20_000).nullable(),
    bytes: z.number().int().nonnegative().max(2_000_000_000).nullable(),
    durationSec: z.number().nonnegative().max(86_400).nullable(),
    format: z.string().max(16).nullable(),
  })
  .strict();

const overrideSchema = z
  .object({
    text: z.string().max(MAX_TEXT_CHARS).optional(),
    title: z.string().max(500).optional(),
    privacy: z.enum(["public", "unlisted", "private"]).optional(),
    /** Feed post, Reel, Story or Short; only formats the platform offers are kept. */
    format: z.enum(POST_FORMATS).optional(),
  })
  .strict();

const draftSchema = z
  .object({
    id: idSchema.optional(),
    text: z.string().max(MAX_TEXT_CHARS),
    accountIds: z.array(accountIdSchema).max(MAX_TARGETS),
    overrides: z.partialRecord(platformSchema, overrideSchema),
    media: z.array(mediaSchema).max(MAX_MEDIA_ITEMS),
    scheduledAt: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .strict();

export type DraftPayload = z.input<typeof draftSchema>;

const rescheduleSchema = z.object({ id: idSchema, scheduledAt: z.iso.datetime({ offset: true }) }).strict();

/* ---------- Helpers ---------- */

class ActionError extends Error {}

function revalidatePublishing() {
  revalidatePath("/posts");
  revalidatePath("/calendar");
  revalidatePath("/compose");
}

/** Runs an action body after authorize("workspace:write") and turns failures into an ActionResult. */
async function run<T>(body: (auth: Authorized) => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  let auth: Authorized;
  try {
    auth = await authorize("workspace:write");
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) return { ok: false, error: err.message };
    throw err;
  }
  try {
    return await body(auth);
  } catch (err) {
    if (err instanceof ActionError) return { ok: false, error: err.message };
    console.error("[actions/posts]", err);
    return { ok: false, error: "Something went wrong saving the post. Try again in a moment." };
  }
}

function firstError(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue ? `Invalid input (${issue.path.join(".") || "post"}): ${issue.message}` : "Invalid input.";
}

/** Target accounts without duplicates, in the order given. */
function uniqueAccounts(accountIds: readonly AccountId[]): AccountId[] {
  return [...new Set(accountIds)];
}

function toContent(input: z.infer<typeof draftSchema>): PostContent {
  const accountIds = uniqueAccounts(input.accountIds);
  // Platforms come from the accounts, never from the client.
  const platforms = platformsOfAccounts(accountIds);
  const overrides: PostContent["overrides"] = {};
  for (const platform of PLATFORMS) {
    const o = input.overrides[platform];
    if (!o) continue;
    const clean = {
      ...(o.text !== undefined && o.text.trim() !== "" ? { text: o.text } : {}),
      ...(o.title !== undefined && o.title.trim() !== "" ? { title: o.title.trim() } : {}),
      ...(o.privacy ? { privacy: o.privacy } : {}),
      // "post" is the default, so it isn't stored; neither is a format the platform doesn't offer.
      ...(o.format && o.format !== "post" && supportsFormat(platform, o.format) ? { format: o.format } : {}),
    };
    if (Object.keys(clean).length > 0) overrides[platform] = clean;
  }
  return { text: input.text, accountIds, platforms, overrides, media: input.media };
}

function checkDraft(input: z.infer<typeof draftSchema>, intent: ValidationIntent): void {
  const issues = validatePost(
    {
      text: input.text,
      platforms: platformsOfAccounts(input.accountIds),
      overrides: input.overrides,
      media: input.media,
      scheduledAt: input.scheduledAt ?? null,
    },
    { intent, now: new Date() },
  );
  if (issues.length > 0) {
    const more = issues.length > 1 ? ` (and ${issues.length - 1} more)` : "";
    throw new ActionError(`${issues[0].message}${more}`);
  }
}

/**
 * Every target must be an account this workspace may post to: a demo
 * account for a demo viewer, an account connected to the user's own
 * workspace otherwise. For scheduling and publishing, accounts that need
 * reconnecting are refused.
 */
async function checkAccounts(accountIds: readonly AccountId[], scope: WorkspaceScope | null, intent: ValidationIntent): Promise<void> {
  if (!scope) {
    if (accountIds.some((id) => !demoAccountById(id))) throw new ActionError("Pick accounts from the list.");
    return;
  }
  const connected = await listConnectedAccounts(scope);
  const byId = new Map<AccountId, ConnectedAccountView>(connected.map((a) => [a.id, a]));
  const missing = accountIds.filter((id) => !byId.has(id));
  if (missing.length > 0) {
    throw new ActionError(
      missing.length === 1
        ? "One of the accounts isn't connected any more. Untick it, or reconnect it on the Accounts page."
        : `${missing.length} of the accounts aren't connected any more. Untick them, or reconnect them on the Accounts page.`,
    );
  }
  if (intent === "draft") return;
  const broken = accountIds.map((id) => byId.get(id)).filter((a): a is ConnectedAccountView => a?.status === "error");
  if (broken.length > 0) {
    const names = broken.map((a) => `${a.name} (${PLATFORM_INFO[a.platform].name})`).join(", ");
    throw new ActionError(`Reconnect ${names} on the Accounts page before publishing there.`);
  }
}

/** Signed-in user's check: media must come from their own workspace's Cloudinary uploads. */
function checkMedia(scope: WorkspaceScope, content: Pick<PostContent, "media">): void {
  for (const item of content.media) {
    if (!flags.media()) {
      throw new ActionError("Media isn't stored until Cloudinary keys are added. Remove the media to save this post.");
    }
    if (!isOwnMediaItem(scope, item)) {
      throw new ActionError("A media file didn't come from this workspace's uploads. Remove it and upload it again.");
    }
  }
}

/** All checks for a composer payload; returns the content to save. `scope` is null for a demo viewer. */
async function prepare(input: z.infer<typeof draftSchema>, scope: WorkspaceScope | null, intent: ValidationIntent): Promise<PostContent> {
  checkDraft(input, intent);
  const content = toContent(input);
  await checkAccounts(content.accountIds, scope, intent);
  if (scope) checkMedia(scope, content);
  return content;
}

/** Creates the post, or updates it when `id` is given (only a post of this workspace). */
async function persist(
  scope: WorkspaceScope,
  id: string | undefined,
  content: PostContent,
  status: "draft" | "scheduled",
  scheduledAt: Date | null,
): Promise<{ id: string; previousMessageId: string | null }> {
  if (!id) {
    const post = await createPost(scope, content, { status, scheduledAt });
    return { id: post.id, previousMessageId: null };
  }
  const updated = await updateEditablePost(scope, id, { ...content, status, scheduledAt, qstashMessageId: null });
  if (!updated) {
    const existing = await getPostDoc(scope, id);
    throw new ActionError(
      existing ? "This post is publishing or already published, so it can't be changed. Duplicate it to reuse it." : "This post no longer exists.",
    );
  }
  return { id, previousMessageId: updated.before.qstashMessageId };
}

/** Queues the exact-time QStash message; returns a note for the toast when it couldn't. */
async function queue(scope: WorkspaceScope, id: string, at: Date): Promise<string> {
  if (!flags.scheduler()) {
    return "Exact-minute publishing needs QStash keys; until then the daily run publishes it after its time.";
  }
  try {
    await setQstashMessageId(scope, id, await schedulePublish(id, at));
    return "";
  } catch (err) {
    console.error("[actions/posts] QStash refused the message", err);
    return "QStash didn't accept the timer, so the daily run will publish it instead.";
  }
}

function accountCount(accountIds: readonly AccountId[]): string {
  return accountIds.length === 1 ? "1 account" : `${accountIds.length} accounts`;
}

function nameList(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** "Lumen & Leaf (Instagram)". */
function targetName(result: PlatformResult | undefined, accountId: AccountId): string {
  return result ? `${result.accountName} (${PLATFORM_INFO[result.platform].name})` : accountId;
}

/* ---------- Actions ---------- */

export async function saveDraft(payload: DraftPayload): Promise<PostActionResult> {
  return run(async (auth) => {
    const parsed = draftSchema.safeParse(payload);
    if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
    const content = await prepare(parsed.data, auth.scope, "draft");
    if (auth.demo) return { ok: true, demo: true, message: DEMO_MESSAGE };

    // A draft keeps its planned time (it shows on the calendar) but has no timer.
    const plannedAt = parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : null;
    const saved = await persist(auth.scope, parsed.data.id, content, "draft", plannedAt);
    await cancelPublish(saved.previousMessageId);
    revalidatePublishing();
    return { ok: true, demo: false, data: { id: saved.id, status: "draft" }, message: "Draft saved." };
  });
}

export async function schedulePost(payload: DraftPayload): Promise<PostActionResult> {
  return run(async (auth) => {
    const parsed = draftSchema.safeParse(payload);
    if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
    const content = await prepare(parsed.data, auth.scope, "schedule");
    if (auth.demo) return { ok: true, demo: true, message: DEMO_MESSAGE };

    const at = new Date(parsed.data.scheduledAt as string);
    const saved = await persist(auth.scope, parsed.data.id, content, "scheduled", at);
    await cancelPublish(saved.previousMessageId);
    const note = await queue(auth.scope, saved.id, at);
    revalidatePublishing();
    return {
      ok: true,
      demo: false,
      data: { id: saved.id, status: "scheduled" },
      message: `Scheduled for ${accountCount(content.accountIds)}.${note ? ` ${note}` : ""}`,
    };
  });
}

const publishNowSchema = z.union([z.object({ id: idSchema }).strict(), draftSchema]);

/**
 * Publishes right away. Takes either a full draft from the composer (saved
 * first, then published) or just `{ id }` to publish or retry a saved post
 * of the user's own workspace.
 */
export async function publishNow(payload: DraftPayload | { id: string }): Promise<PostActionResult> {
  return run(async (auth) => {
    const parsed = publishNowSchema.safeParse(payload);
    if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

    let id: string;
    let accountIds: AccountId[];
    if (!("text" in parsed.data)) {
      if (auth.demo) return { ok: true, demo: true, message: DEMO_MESSAGE };
      const existing = await getPostDoc(auth.scope, parsed.data.id);
      if (!existing) throw new ActionError("This post no longer exists.");
      if (!EDITABLE_STATUSES.includes(existing.status)) {
        throw new ActionError(existing.status === "publishing" ? "This post is already publishing." : "This post is already published.");
      }
      const draft = { ...existing, scheduledAt: null };
      const issues = validatePost(draft, { intent: "publish" });
      if (issues.length > 0) throw new ActionError(`${issues[0].message} Open the post to fix it.`);
      if (existing.accountIds.length === 0) throw new ActionError("This post has no accounts to go to. Open it and pick some.");
      // Only the accounts it hasn't reached yet need to be connected.
      await checkAccounts(
        existing.accountIds.filter((a) => existing.results?.[a]?.status !== "published"),
        auth.scope,
        "publish",
      );
      checkMedia(auth.scope, existing);
      id = existing._id;
      accountIds = existing.accountIds;
      await cancelPublish(existing.qstashMessageId);
    } else {
      const content = await prepare(parsed.data, auth.scope, "publish");
      if (auth.demo) return { ok: true, demo: true, message: DEMO_MESSAGE };
      const saved = await persist(auth.scope, parsed.data.id, content, "draft", null);
      await cancelPublish(saved.previousMessageId);
      id = saved.id;
      accountIds = content.accountIds;
    }

    const outcome = await publishPost(auth.scope, id, { retry: true, by: auth.user.userId });
    revalidatePublishing();
    if (outcome.status === "skipped") {
      throw new ActionError(outcome.reason === "not-claimable" ? "This post is already publishing." : "This post no longer exists.");
    }

    const results = outcome.post.results;
    const failed = accountIds.filter((a) => results[a]?.status !== "published");
    const succeeded = accountIds.filter((a) => results[a]?.status === "published");
    const failures = failed.map((a) => `${targetName(results[a], a)}: ${results[a]?.error ?? "not sent"}`).join(" · ");
    const message =
      outcome.status === "published"
        ? `Published to ${nameList(succeeded.map((a) => targetName(results[a], a)))}.`
        : outcome.status === "partial"
          ? `Published to ${nameList(succeeded.map((a) => targetName(results[a], a)))}. Failed on ${failures}`
          : `Couldn't publish. ${failures}`;
    return { ok: true, demo: false, data: { id, status: outcome.status }, message };
  });
}

/** Moves a draft or scheduled post to a new time (the calendar's drag and drop). */
export async function reschedule(payload: { id: string; scheduledAt: string }): Promise<PostActionResult> {
  return run(async (auth) => {
    const parsed = rescheduleSchema.safeParse(payload);
    if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
    const at = new Date(parsed.data.scheduledAt);
    if (at.getTime() < Date.now() + 60_000) return { ok: false, error: "Pick a time at least a minute from now." };
    if (auth.demo) return { ok: true, demo: true, message: DEMO_MESSAGE };

    const existing = await getPostDoc(auth.scope, parsed.data.id);
    if (!existing) throw new ActionError("This post no longer exists.");
    if (existing.status !== "draft" && existing.status !== "scheduled") {
      throw new ActionError("Only drafts and scheduled posts can be moved.");
    }
    const updated = await updateEditablePost(auth.scope, existing._id, { scheduledAt: at, qstashMessageId: null });
    if (!updated) throw new ActionError("This post changed while you were moving it. Refresh and try again.");
    await cancelPublish(updated.before.qstashMessageId);

    let note = "";
    if (updated.after.status === "scheduled") note = await queue(auth.scope, existing._id, at);
    revalidatePublishing();
    return {
      ok: true,
      demo: false,
      data: { id: existing._id, status: updated.after.status },
      message: `${updated.after.status === "scheduled" ? "Rescheduled" : "Draft moved"}.${note ? ` ${note}` : ""}`,
    };
  });
}

export async function deletePost(id: string): Promise<PostActionResult> {
  return run(async (auth) => {
    const parsed = idSchema.safeParse(id);
    if (!parsed.success) return { ok: false, error: "Invalid post id." };
    if (auth.demo) return { ok: true, demo: true, message: DEMO_MESSAGE };

    const deleted = await deletePostUnlessPublishing(auth.scope, parsed.data);
    if (!deleted) {
      const existing = await getPostDoc(auth.scope, parsed.data);
      throw new ActionError(existing ? "This post is publishing right now. Try again in a minute." : "This post was already deleted.");
    }
    await cancelPublish(deleted.qstashMessageId);
    // Ids and status only; never the post's text.
    await recordAudit(
      "post.delete",
      { userId: auth.user.userId, workspaceId: auth.scope.workspaceId },
      `${deleted.status} post ${deleted._id} (${(deleted.platforms ?? []).join(", ") || "no platform"})`,
    );
    revalidatePublishing();
    return { ok: true, demo: false, data: { id: deleted._id, status: deleted.status }, message: "Post deleted." };
  });
}

/** Copies a post's content into a new draft (no time, no results), in the same workspace. */
export async function duplicatePost(id: string): Promise<PostActionResult> {
  return run(async (auth) => {
    const parsed = idSchema.safeParse(id);
    if (!parsed.success) return { ok: false, error: "Invalid post id." };
    if (auth.demo) return { ok: true, demo: true, message: DEMO_MESSAGE };

    const source = await getPostDoc(auth.scope, parsed.data);
    if (!source) throw new ActionError("This post no longer exists.");
    const copy = await createPost(
      auth.scope,
      { text: source.text, accountIds: source.accountIds ?? [], platforms: source.platforms, overrides: source.overrides ?? {}, media: source.media ?? [] },
      { status: "draft", scheduledAt: null },
    );
    revalidatePublishing();
    return { ok: true, demo: false, data: { id: copy.id, status: "draft" }, message: "Copied to a new draft." };
  });
}
