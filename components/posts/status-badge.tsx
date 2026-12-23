import { CircleAlert, CircleCheck, CircleDashed, CircleX, Clock, LoaderCircle, type LucideIcon } from "lucide-react";
import type { PlatformResult, PostStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Status always shows as icon + words, never color alone. */
const STATUS: Record<PostStatus, { label: string; icon: LucideIcon; className: string }> = {
  draft: { label: "Draft", icon: CircleDashed, className: "bg-surface-2 text-ink-2" },
  scheduled: { label: "Scheduled", icon: Clock, className: "bg-accent-soft text-accent-text" },
  publishing: { label: "Publishing", icon: LoaderCircle, className: "bg-accent-soft text-accent-text" },
  published: { label: "Published", icon: CircleCheck, className: "bg-good-soft text-good" },
  partial: { label: "Partly published", icon: CircleAlert, className: "bg-warn-soft text-ink" },
  failed: { label: "Failed", icon: CircleX, className: "bg-bad-soft text-bad" },
};

export function statusLabel(status: PostStatus): string {
  return STATUS[status].label;
}

export function StatusBadge({ status, compact = false, className }: { status: PostStatus; compact?: boolean; className?: string }) {
  const { label, icon: Icon, className: tone } = STATUS[status];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full font-medium",
        compact ? "px-1.5 py-0 text-[11px]" : "px-2 py-0.5 text-xs",
        tone,
        className,
      )}
    >
      <Icon aria-hidden className={cn(compact ? "size-3" : "size-3.5", status === "publishing" && "animate-spin")} />
      {label}
    </span>
  );
}

const RESULT: Record<PlatformResult["status"], { label: string; icon: LucideIcon; className: string }> = {
  published: { label: "Published", icon: CircleCheck, className: "text-good" },
  failed: { label: "Failed", icon: CircleX, className: "text-bad" },
  skipped: { label: "Skipped", icon: CircleDashed, className: "text-ink-2" },
};

/** One platform's outcome: icon + word. */
export function ResultLabel({ status, className }: { status: PlatformResult["status"]; className?: string }) {
  const { label, icon: Icon, className: tone } = RESULT[status];
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", tone, className)}>
      <Icon aria-hidden className="size-3.5" />
      {label}
    </span>
  );
}
