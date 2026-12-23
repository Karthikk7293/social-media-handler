"use client";

import { LoaderCircle, Send } from "lucide-react";
import { useId, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { lastIncomingAt, replyLimit } from "@/lib/inbox/filter";
import { formatNumber } from "@/lib/format";
import { PLATFORM_INFO, countChars } from "@/lib/platforms/meta";
import { cn } from "@/lib/utils";
import type { SendState, ViewItem } from "./model";

const MESSAGING_WINDOW_MS = 24 * 3_600_000;

/** A line under the box about who sees the reply, or what may stop it. */
function replyHint(item: ViewItem, now: Date): string {
  const name = PLATFORM_INFO[item.platform].name;
  if (item.demo) return `Demo item: nothing is sent to ${name}.`;
  if (item.kind === "message") {
    const quiet = now.getTime() - Date.parse(lastIncomingAt(item)) > MESSAGING_WINDOW_MS;
    if (quiet && (item.platform === "instagram" || item.platform === "facebook")) {
      return `Their last message is over 24 hours old. ${name} only delivers replies within 24 hours of it, so this may be refused.`;
    }
    return `Only ${item.authorName} sees this reply.`;
  }
  if (item.platform === "x") return `Your reply is posted publicly from ${item.accountName} on X.`;
  return `Your reply is public on ${name}.`;
}

export function ReplyBox({
  item,
  draft,
  onDraftChange,
  onSend,
  sendState,
  now,
  textareaRef,
}: {
  item: ViewItem;
  draft: string;
  onDraftChange: (text: string) => void;
  onSend: (text: string) => void;
  sendState: SendState | undefined;
  now: Date;
  textareaRef: Ref<HTMLTextAreaElement>;
}) {
  const id = useId();
  const counterId = `${id}-count`;
  const hintId = `${id}-hint`;
  const limit = replyLimit(item.platform, item.kind);
  const text = draft.trim();
  const used = countChars(item.platform, text);
  const over = used > limit;
  const sending = sendState?.state === "sending";
  const canSend = text.length > 0 && !over && !sending;
  const nearLimit = used > limit * 0.9;

  function submit(e?: { preventDefault(): void }) {
    e?.preventDefault();
    if (canSend) onSend(text);
  }

  return (
    <form onSubmit={submit} aria-label={`Reply to ${item.authorName}`} className="flex flex-col gap-2">
      <label htmlFor={`${id}-text`} className="text-sm font-medium text-ink">
        Reply as {item.accountName} on {PLATFORM_INFO[item.platform].name}
      </label>
      <Textarea
        ref={textareaRef}
        id={`${id}-text`}
        value={draft}
        onChange={(e) => onDraftChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(e);
        }}
        rows={3}
        placeholder={`Write a reply to ${item.authorName}…`}
        aria-describedby={`${counterId} ${hintId}`}
        aria-invalid={over || undefined}
        className={cn("min-h-20 resize-y", over && "border-bad focus:border-bad focus:ring-bad/20")}
      />

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p id={counterId} className={cn("text-xs tabular", over ? "font-semibold text-bad" : nearLimit ? "text-ink" : "text-ink-3")}>
          {formatNumber(used)} / {formatNumber(limit)} characters
          {over ? ` · ${formatNumber(used - limit)} over the limit` : ""}
        </p>
        {/* Announced once when crossing the limit, not on every keystroke. */}
        <span className="sr-only" aria-live="polite">
          {over ? "Over the character limit." : ""}
        </span>
        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-ink-3 sm:inline">
            <kbd className="font-sans">⌘</kbd>/<kbd className="font-sans">Ctrl</kbd> + <kbd className="font-sans">Enter</kbd>
          </span>
          <Button type="submit" size="sm" disabled={!canSend}>
            {sending ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4" />}
            {sending ? "Sending…" : "Send"}
          </Button>
        </div>
      </div>

      <p id={hintId} className="text-xs text-ink-2">
        {replyHint(item, now)}
      </p>

      <p role="status" aria-live="polite" className={cn("text-xs", sendState?.state === "error" ? "text-bad" : "text-ink-2", !sendState && "sr-only")}>
        {sendState?.state === "sending"
          ? "Sending your reply…"
          : sendState?.state === "error"
            ? `Not sent: ${sendState.message}`
            : sendState?.state === "sent"
              ? sendState.message
              : ""}
      </p>
    </form>
  );
}
