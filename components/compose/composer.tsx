"use client";

import { CalendarClock, CircleAlert, Info, Save, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { publishNow, saveDraft, schedulePost, type DraftPayload, type PostActionResult } from "@/app/actions/posts";
import { useHydrated, useNow } from "@/components/posts/use-hydrated";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/field";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { PLATFORM_INFO, PLATFORMS } from "@/lib/platforms/meta";
import { localInputToIso, monthKey, monthOf, toLocalInputValue } from "@/lib/posts/calendar";
import { platformsOfAccounts } from "@/lib/posts/targets";
import { issuesFor, postNotes, textStatus, validatePost, type ValidationIssue } from "@/lib/posts/validate";
import type { AccountId, Platform, PlatformContent, Post } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AccountPicker } from "./account-picker";
import { CharCounter } from "./char-counter";
import { MediaUploader, useMediaList } from "./media-uploader";
import { PlatformOverrides } from "./platform-overrides";
import { Previews } from "./previews";
import { ScheduleField } from "./schedule-field";
import type { ComposerAccount, ComposerInitial, ComposerPlatform, ComposerWorkspace } from "./types";

interface ComposerProps {
  initial: ComposerInitial;
  platforms: ComposerPlatform[];
  workspace: ComposerWorkspace;
}

/** Renders after hydration only, so the schedule input uses the viewer's local time. */
export function Composer(props: ComposerProps) {
  const hydrated = useHydrated();
  if (!hydrated) return <ComposerSkeleton />;
  return <ComposerForm {...props} />;
}

function ComposerSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]" aria-busy="true" aria-label="Loading the composer">
      <div className="flex flex-col gap-4">
        {[40, 56, 32].map((h) => (
          <div key={h} className="animate-pulse rounded-xl border border-line bg-surface" style={{ height: `${h * 4}px` }} />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-xl border border-line bg-surface" />
    </div>
  );
}

type Intent = "draft" | "schedule" | "publish";

function initialSchedule(initial: ComposerInitial): string {
  if (initial.scheduledAt) return toLocalInputValue(new Date(initial.scheduledAt));
  if (initial.date) return `${initial.date}T09:00`;
  return "";
}

function ComposerForm({ initial, platforms, workspace }: ComposerProps) {
  const router = useRouter();
  const now = useNow();
  const [postId, setPostId] = useState<string | null>(initial.id);
  const [status, setStatus] = useState<Post["status"] | null>(initial.status);
  const [accountIds, setAccountIds] = useState<AccountId[]>(initial.accountIds);
  const [text, setText] = useState(initial.text);
  const [overrides, setOverrides] = useState<Post["overrides"]>(initial.overrides);
  const [scheduleLocal, setScheduleLocal] = useState(() => initialSchedule(initial));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [attempted, setAttempted] = useState<Intent | null>(null);
  const [running, setRunning] = useState<Intent | null>(null);
  const [pending, startTransition] = useTransition();
  const issuesRef = useRef<HTMLDivElement>(null);
  const { media, add, remove, move } = useMediaList(initial.media, workspace.uploads);

  const selectedPlatforms = useMemo(() => platformsOfAccounts(accountIds), [accountIds]);
  const allAccounts = useMemo(() => platforms.flatMap((p) => p.accounts), [platforms]);
  const accountsByPlatform = useMemo(() => {
    const map: Partial<Record<Platform, ComposerAccount[]>> = {};
    for (const a of allAccounts) if (accountIds.includes(a.id)) (map[a.platform] ??= []).push(a);
    return map;
  }, [allAccounts, accountIds]);

  const readyMedia = media.flatMap((m) => (m.item && m.state !== "error" ? [m.item] : []));
  const uploading = media.some((m) => m.state === "uploading");
  const failedUploads = media.filter((m) => m.state === "error").length;
  const scheduledAt = scheduleLocal ? localInputToIso(scheduleLocal) : null;

  const draft = {
    text,
    platforms: selectedPlatforms,
    overrides,
    // Size and length (from the upload) let Story, Reel and Short limits be checked here too.
    media: media
      .filter((m) => m.state !== "error")
      .map((m) => ({ type: m.type, width: m.item?.width ?? null, height: m.item?.height ?? null, durationSec: m.item?.durationSec ?? null })),
    scheduledAt,
  };
  // Live checks: what publishing needs; the time is checked once there is one.
  const issues: ValidationIssue[] = validatePost(draft, {
    intent: scheduledAt ? "schedule" : "publish",
    now: new Date(now),
  });
  const scheduleIssue = scheduleLocal && !scheduledAt ? "Enter a full date and time." : (issuesFor(issues, null, "scheduledAt")[0]?.message ?? null);
  const generalIssues = issues.filter((i) => i.field !== "scheduledAt" && i.field !== "title");
  const mediaProblems = issues.filter((i) => i.field === "media").map((i) => i.message);
  // Worth knowing, never blocking: text a Story won't show, a video whose length couldn't be read.
  const notes: ValidationIssue[] = postNotes(draft);

  const busy = pending || running !== null;
  const isScheduled = status === "scheduled";

  function setOverride(platform: Platform, patch: PlatformContent) {
    setOverrides((prev) => ({ ...prev, [platform]: { ...prev[platform], ...patch } }));
  }

  function payload(): DraftPayload {
    const cleaned: Post["overrides"] = {};
    for (const p of selectedPlatforms) if (overrides[p]) cleaned[p] = overrides[p];
    return {
      ...(postId ? { id: postId } : {}),
      text,
      accountIds,
      overrides: cleaned,
      media: readyMedia,
      scheduledAt,
    };
  }

  function blockers(intent: Intent): string | null {
    if (uploading) return "Wait for the uploads to finish.";
    if (failedUploads > 0) return "Remove the media that failed to upload first.";
    const relevant = validatePost({ ...draft, scheduledAt: intent === "schedule" ? scheduledAt : null }, { intent, now: new Date() });
    if (intent === "schedule" && scheduleLocal && !scheduledAt) return "Enter a full date and time.";
    if (relevant.length > 0) return relevant.length === 1 ? relevant[0].message : `Fix ${relevant.length} problems first: ${relevant[0].message}`;
    return null;
  }

  function report(result: PostActionResult, intent: Intent) {
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (result.demo) {
      const what = intent === "publish" ? "Nothing was posted." : intent === "schedule" ? "Nothing was scheduled." : "The draft wasn't stored.";
      const next = workspace.visitor ? "Sign in to post to your own accounts." : "Add your keys on the Setup page to make it real.";
      toast("Demo mode — not saved", { description: `${what} ${next}` });
      return;
    }
    const data = result.data;
    if (!data) return;
    if (data.status === "failed") toast.error(result.message ?? "Couldn't publish.");
    else if (data.status === "partial") toast.warning(result.message ?? "Published to some accounts only.");
    else toast.success(result.message ?? "Saved.");

    setPostId(data.id);
    setStatus(data.status);
    if (intent === "draft") {
      router.replace(`/compose?id=${data.id}`, { scroll: false });
    } else if (intent === "schedule" && scheduledAt) {
      router.push(`/calendar?month=${monthKey(monthOf(new Date(scheduledAt)))}`);
    } else if (data.status === "failed") {
      router.replace(`/compose?id=${data.id}`, { scroll: false });
    } else {
      router.push("/posts");
    }
  }

  function run(intent: Intent) {
    setAttempted(intent);
    const blocker = blockers(intent);
    if (blocker) {
      toast.error(blocker);
      issuesRef.current?.focus();
      return;
    }
    setRunning(intent);
    startTransition(async () => {
      try {
        const body = payload();
        const result =
          intent === "draft" ? await saveDraft(body) : intent === "schedule" ? await schedulePost(body) : await publishNow({ ...body, scheduledAt: null });
        report(result, intent);
      } catch {
        toast.error("Couldn't reach the server. Check your connection and try again.");
      } finally {
        setRunning(null);
        setConfirmOpen(false);
      }
    });
  }

  const selectedAccounts = allAccounts.filter((a) => accountIds.includes(a.id));
  const sharedStatuses = selectedPlatforms.map((p) => ({ platform: p, status: textStatus({ text, overrides }, p) }));
  const overLimit = sharedStatuses.filter((s) => s.status.over > 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <Card>
          <CardBody>
            <AccountPicker platforms={platforms} selected={accountIds} onChange={setAccountIds} demo={workspace.demo} visitor={workspace.visitor} />
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex flex-col gap-5">
            <Field
              label="Post text"
              htmlFor="post-text"
              hint={
                selectedPlatforms.length > 0 ? (
                  <span className="flex flex-wrap gap-x-4 gap-y-1">
                    {sharedStatuses.map(({ platform, status: s }) => (
                      <CharCounter key={platform} platform={platform} status={s} />
                    ))}
                  </span>
                ) : (
                  "Shared by every platform unless you customize it below."
                )
              }
            >
              <Textarea
                id="post-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={6}
                placeholder="What do you want to share?"
                aria-describedby="post-text-status"
              />
            </Field>
            <p id="post-text-status" className="sr-only" aria-live="polite">
              {overLimit.length > 0
                ? overLimit.map((o) => `${PLATFORM_INFO[o.platform].name} is ${o.status.over} characters over the limit.`).join(" ")
                : ""}
            </p>

            <MediaUploader
              media={media}
              onAdd={add}
              onRemove={remove}
              onMove={move}
              uploads={workspace.uploads}
              demo={workspace.demo}
              visitor={workspace.visitor}
              canSetup={workspace.canSetup}
              problems={attempted || media.length > 0 ? mediaProblems : []}
            />
          </CardBody>
        </Card>

        {selectedPlatforms.length > 0 ? (
          <Card>
            <CardHeader
              title="Customize per platform"
              description="Pick how each platform gets it (a post, Reel, Story or Short) and give it its own text. YouTube also needs a title."
            />
            <CardBody>
              <PlatformOverrides platforms={selectedPlatforms} text={text} overrides={overrides} onChange={setOverride} issues={issues} />
            </CardBody>
          </Card>
        ) : null}

        <Card>
          <CardBody className="flex flex-col gap-5">
            <ScheduleField value={scheduleLocal} onChange={setScheduleLocal} scheduler={workspace.scheduler || workspace.visitor} canSetup={workspace.canSetup} error={scheduleLocal ? scheduleIssue : null} now={now} />

            <div ref={issuesRef} tabIndex={-1} aria-live="polite" className="focus-visible:outline-none">
              {generalIssues.length > 0 && (attempted || accountIds.length > 0) ? (
                <div className="rounded-lg border border-bad/30 bg-bad-soft p-3">
                  <p className="text-sm font-medium text-ink">Before this can go out:</p>
                  <ul className="mt-1.5 flex flex-col gap-1">
                    {generalIssues.map((issue) => (
                      <li key={`${issue.platform}-${issue.field}-${issue.message}`} className="flex items-start gap-1.5 text-sm text-ink">
                        {issue.platform ? (
                          <PlatformIcon platform={issue.platform} size={16} className="mt-0.5" />
                        ) : (
                          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-bad" />
                        )}
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-ink-2">Drafts can still be saved.</p>
                </div>
              ) : null}
              {notes.length > 0 ? (
                <div className={cn("rounded-lg border border-line bg-surface-2 p-3", generalIssues.length > 0 && (attempted || accountIds.length > 0) && "mt-3")}>
                  <p className="text-sm font-medium text-ink">Good to know:</p>
                  <ul className="mt-1.5 flex flex-col gap-1">
                    {notes.map((note) => (
                      <li key={`${note.platform}-${note.field}-${note.message}`} className="flex items-start gap-1.5 text-sm text-ink-2">
                        {note.platform ? (
                          <PlatformIcon platform={note.platform} size={16} className="mt-0.5" />
                        ) : (
                          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
                        )}
                        {note.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
              <Button variant="secondary" onClick={() => run("draft")} disabled={busy}>
                <Save aria-hidden className="size-4" />
                {running === "draft" ? "Saving…" : isScheduled ? "Move to drafts" : "Save draft"}
              </Button>
              <Button variant="secondary" onClick={() => run("schedule")} disabled={busy || !scheduleLocal} title={scheduleLocal ? undefined : "Pick a time first"}>
                <CalendarClock aria-hidden className="size-4" />
                {running === "schedule" ? "Scheduling…" : isScheduled ? "Update schedule" : "Schedule"}
              </Button>
              <Button
                onClick={() => {
                  setAttempted("publish");
                  const blocker = blockers("publish");
                  if (blocker) {
                    toast.error(blocker);
                    issuesRef.current?.focus();
                    return;
                  }
                  setConfirmOpen(true);
                }}
                disabled={busy}
              >
                <Send aria-hidden className="size-4" />
                {running === "publish" ? "Publishing…" : "Publish now"}
              </Button>
            </div>
            {!scheduleLocal ? <p className="text-right text-xs text-ink-2">To schedule, pick a time above.</p> : null}
          </CardBody>
        </Card>
      </div>

      <aside className="min-w-0 lg:sticky lg:top-6 lg:self-start" aria-label="Previews">
        <Card>
          <CardHeader title="Preview" description="Roughly how it will look." />
          <CardBody>
            <Previews
              platforms={selectedPlatforms}
              accountsByPlatform={accountsByPlatform}
              text={text}
              overrides={overrides}
              media={media.filter((m) => m.state !== "error").map((m) => ({ url: m.previewUrl, type: m.type, durationSec: m.item?.durationSec ?? null }))}
            />
          </CardBody>
        </Card>
      </aside>

      <Dialog open={confirmOpen} onOpenChange={(open) => !busy && setConfirmOpen(open)}>
        <DialogContent
          title="Publish now?"
          description={
            workspace.demo
              ? "This is the demo workspace: nothing will really be posted."
              : `This posts to ${selectedAccounts.length === 1 ? "1 account" : `${selectedAccounts.length} accounts`} right away.`
          }
        >
          <ul className="mb-5 flex flex-col gap-2">
            {PLATFORMS.flatMap((p) =>
              (accountsByPlatform[p] ?? []).map((a) => (
                <li key={a.id} className="flex items-center gap-2 text-sm text-ink">
                  <PlatformIcon platform={p} size={18} />
                  <span className="font-medium">{a.name}</span>
                  {a.handle ? <span className="text-ink-2">{a.handle.startsWith("@") ? a.handle : `@${a.handle}`}</span> : null}
                </li>
              )),
            )}
          </ul>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <DialogClose asChild>
              <Button variant="secondary" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button onClick={() => run("publish")} disabled={busy}>
              <Send aria-hidden className="size-4" />
              {running === "publish" ? "Publishing…" : "Publish now"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
