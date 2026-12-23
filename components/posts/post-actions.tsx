"use client";

import { Copy, Pencil, RotateCcw, SquareArrowOutUpRight, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deletePost, duplicatePost, publishNow, type PostActionResult } from "@/app/actions/posts";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import { pendingTargets, postTargets, type TargetLabel } from "@/lib/posts/targets";
import type { Post } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { AccountLabel } from "./account-chips";

const DEMO_TITLE = "Demo mode — not saved";

/** "Lumen & Leaf (Instagram), Lumen & Leaf (Facebook) and …" */
function nameList(targets: readonly TargetLabel[]): string {
  const names = targets.map((t) => `${t.name} (${PLATFORM_INFO[t.platform].name})`);
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Toasts a plain action result. Returns true when it was a live success. */
function report(res: PostActionResult, demoDescription: string, fallback: string): boolean {
  if (!res.ok) {
    toast.error(res.error);
    return false;
  }
  if (res.demo) {
    toast(DEMO_TITLE, { description: demoDescription });
    return false;
  }
  toast.success(res.message ?? fallback);
  return true;
}

export function PostActions({
  post,
  accounts,
  label,
  className,
}: {
  post: Post;
  accounts: readonly AccountLabel[];
  label: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<"delete" | "retry" | null>(null);

  const publishing = post.status === "publishing";
  const canRetry = post.status === "failed" || post.status === "partial";
  const targets = postTargets(post, accounts);
  const pendingIds = new Set(pendingTargets(post));
  const retryTargets = targets.filter((t) => pendingIds.has(t.id));
  const liveTargets = targets.filter((t) => t.result?.status === "published");

  function onDuplicate() {
    startTransition(async () => {
      const res = await duplicatePost(post.id);
      if (report(res, "Nothing was copied.", "Copied to a new draft.") && res.ok && res.data) {
        router.push(`/compose?id=${res.data.id}`);
      }
    });
  }

  function onDelete() {
    startTransition(async () => {
      const res = await deletePost(post.id);
      report(res, "Nothing was deleted.", "Post deleted.");
      setDialog(null);
    });
  }

  function onRetry() {
    startTransition(async () => {
      const res = await publishNow({ id: post.id });
      setDialog(null);
      if (!res.ok) {
        toast.error(res.error);
      } else if (res.demo) {
        toast(DEMO_TITLE, { description: "Nothing was posted." });
      } else if (res.data?.status === "failed") {
        toast.error(res.message ?? "Couldn't publish.");
      } else if (res.data?.status === "partial") {
        toast.warning(res.message ?? "Published to some platforms only.");
      } else {
        toast.success(res.message ?? "Published.");
      }
    });
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {!publishing ? (
        <ButtonLink href={`/compose?id=${encodeURIComponent(post.id)}`} variant="secondary" size="sm" aria-label={`${post.status === "published" ? "Open" : "Edit"} post: ${label}`}>
          {post.status === "published" ? <SquareArrowOutUpRight aria-hidden className="size-4" /> : <Pencil aria-hidden className="size-4" />}
          {post.status === "published" ? "Open" : "Edit"}
        </ButtonLink>
      ) : null}

      {canRetry && retryTargets.length > 0 ? (
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => setDialog("retry")} aria-label={`Retry post: ${label}`}>
          <RotateCcw aria-hidden className="size-4" />
          Retry
        </Button>
      ) : null}

      <Button variant="ghost" size="sm" disabled={pending} onClick={onDuplicate} aria-label={`Duplicate post: ${label}`}>
        <Copy aria-hidden className="size-4" />
        Duplicate
      </Button>

      {!publishing ? (
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => setDialog("delete")} aria-label={`Delete post: ${label}`} className="text-bad hover:bg-bad-soft hover:text-bad">
          <Trash2 aria-hidden className="size-4" />
          Delete
        </Button>
      ) : null}

      <Dialog open={dialog === "delete"} onOpenChange={(open) => setDialog(open ? "delete" : null)}>
        <DialogContent title="Delete this post?" description={label}>
          <div className="flex flex-col gap-2 text-sm text-ink-2">
            {liveTargets.length > 0 ? (
              <p>It stays live on {nameList(liveTargets)}. Deleting only removes it from this app.</p>
            ) : null}
            {post.status === "scheduled" ? <p>It won&apos;t go out at its scheduled time.</p> : null}
            <p>This can&apos;t be undone.</p>
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button variant="danger" disabled={pending} onClick={onDelete}>
              <Trash2 aria-hidden className="size-4" />
              {pending ? "Deleting…" : "Delete post"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "retry"} onOpenChange={(open) => setDialog(open ? "retry" : null)}>
        <DialogContent
          title="Retry publishing?"
          description="This publishes now to the accounts below. Accounts that already have the post are skipped, so nothing is posted twice."
        >
          <ul className="flex flex-col gap-2" aria-label="Accounts to retry">
            {retryTargets.map((target) => (
              <li key={target.id} className="flex min-w-0 items-center gap-2 text-sm text-ink">
                <PlatformIcon platform={target.platform} size={18} />
                <span className="truncate">
                  {target.name}
                  {target.handle ? <span className="text-ink-2"> @{target.handle.replace(/^@/, "")}</span> : null}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button disabled={pending || retryTargets.length === 0} onClick={onRetry}>
              <RotateCcw aria-hidden className={cn("size-4", pending && "animate-spin")} />
              {pending ? "Publishing…" : `Publish to ${retryTargets.length} ${retryTargets.length === 1 ? "account" : "accounts"}`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
