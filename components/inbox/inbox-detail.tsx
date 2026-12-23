"use client";

import { ArrowLeft, ExternalLink, LoaderCircle, Mail, MailOpen } from "lucide-react";
import type { Ref } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PlatformIcon } from "@/components/ui/platform-icon";
import type { InboxPlatformStatus } from "@/lib/inbox/filter";
import { formatRelative } from "@/lib/format";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import { cn } from "@/lib/utils";
import { AuthorAvatar } from "./author-avatar";
import { KIND_ICON, displayHandle, kindLabel, platformDemoReason, type SendState, type ThreadReply, type ViewItem } from "./model";
import { ReplyBox } from "./reply-box";

export const DETAIL_HEADING_ID = "inbox-detail-heading";

const absoluteFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

function Stamp({ iso, now }: { iso: string; now: Date }) {
  return (
    <time dateTime={iso} title={absoluteFormat.format(new Date(iso))} suppressHydrationWarning className="tabular">
      {formatRelative(iso, now)}
    </time>
  );
}

function Message({
  author,
  text,
  createdAt,
  fromUs,
  status,
  now,
}: {
  author: string;
  text: string;
  createdAt: string;
  fromUs: boolean;
  status?: ThreadReply["status"];
  now: Date;
}) {
  return (
    <li className={cn("flex flex-col gap-1", fromUs ? "items-end" : "items-start")}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
        <span className="font-medium text-ink">{fromUs ? `${author} (you)` : author}</span>
        <Stamp iso={createdAt} now={now} />
        {status === "sending" ? (
          <span className="inline-flex items-center gap-1">
            <LoaderCircle aria-hidden className="size-3 animate-spin" />
            Sending…
          </span>
        ) : null}
        {status === "demo" ? <Badge tone="warn">Demo · not sent</Badge> : null}
      </p>
      <p
        className={cn(
          "max-w-[min(85%,36rem)] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-ink",
          fromUs ? "rounded-tr-md bg-accent-soft" : "rounded-tl-md bg-surface-2",
          status === "sending" && "opacity-70",
        )}
      >
        {text}
      </p>
    </li>
  );
}

export function InboxDetail({
  item,
  status,
  now,
  headingRef,
  textareaRef,
  draft,
  onDraftChange,
  onSend,
  sendState,
  onToggleRead,
  onBack,
}: {
  item: ViewItem;
  status: InboxPlatformStatus | undefined;
  now: Date;
  headingRef: Ref<HTMLHeadingElement>;
  textareaRef: Ref<HTMLTextAreaElement>;
  draft: string;
  onDraftChange: (text: string) => void;
  onSend: (text: string) => void;
  sendState: SendState | undefined;
  onToggleRead: () => void;
  onBack: () => void;
}) {
  const KindIcon = KIND_ICON[item.kind];
  const handle = displayHandle(item.platform, item.authorHandle);
  const kind = kindLabel(item.platform, item.kind);

  return (
    <article aria-labelledby={DETAIL_HEADING_ID} className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-col gap-3 border-b border-line p-4">
        <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2 self-start lg:hidden">
          <ArrowLeft aria-hidden className="size-4" />
          Back to conversations
        </Button>

        <div className="flex flex-wrap items-start gap-3">
          <AuthorAvatar name={item.authorName} url={item.authorAvatarUrl} platform={item.platform} size={44} />
          <div className="min-w-0 flex-1">
            <h2
              id={DETAIL_HEADING_ID}
              ref={headingRef}
              tabIndex={-1}
              className="truncate text-base font-semibold text-ink focus:outline-none focus-visible:underline"
            >
              {item.authorName}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
              {handle ? <span className="truncate">{handle}</span> : null}
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="inline-flex">
                  <PlatformIcon platform={item.platform} size={16} />
                </span>
                {PLATFORM_INFO[item.platform].name}
              </span>
              <span className="inline-flex items-center gap-1">
                <KindIcon aria-hidden className="size-3.5" />
                {kind}
              </span>
              <span className="min-w-0 truncate">
                to <span className="font-medium text-ink">{item.accountName}</span>
              </span>
              {item.demo && status ? <DemoBadge reason={platformDemoReason(status)} href={status.fixHref} /> : null}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={onToggleRead}>
            {item.read ? <Mail aria-hidden className="size-4" /> : <MailOpen aria-hidden className="size-4" />}
            {item.read ? "Mark unread" : "Mark read"}
          </Button>
        </div>
      </header>

      {/* Focusable so the thread can be scrolled from the keyboard. */}
      <div role="region" aria-label="Conversation thread" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto p-4 focus-visible:-outline-offset-2">
        {item.contextTitle ? (
          <p className="mb-4 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-ink-2">
            {item.kind === "comment" ? "Comment on " : "About "}
            {item.contextUrl ? (
              <a
                href={item.contextUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent-text underline-offset-2 hover:underline"
              >
                {item.contextTitle}
                <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : (
              <span className="font-medium text-ink">{item.contextTitle}</span>
            )}
          </p>
        ) : null}

        <ol aria-label="Conversation" className="flex flex-col gap-4">
          <Message author={item.authorName} text={item.text} createdAt={item.createdAt} fromUs={false} now={now} />
          {item.replies.map((reply) => (
            <Message
              key={reply.key}
              author={reply.authorName}
              text={reply.text}
              createdAt={reply.createdAt}
              fromUs={reply.fromUs}
              status={reply.status}
              now={now}
            />
          ))}
        </ol>
      </div>

      <div className="border-t border-line p-4">
        <ReplyBox
          item={item}
          draft={draft}
          onDraftChange={onDraftChange}
          onSend={onSend}
          sendState={sendState}
          now={now}
          textareaRef={textareaRef}
        />
      </div>
    </article>
  );
}
