import { Globe, Heart, MessageCircle, Repeat2, Send, Share2, ThumbsDown, ThumbsUp } from "lucide-react";
import type { ReactNode } from "react";
import { MediaThumb } from "@/components/posts/media-thumb";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import { formatOf, formatRule } from "@/lib/posts/formats";
import { effectiveText } from "@/lib/posts/validate";
import type { MediaItem, Platform, Post, PostFormat } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { ComposerAccount } from "./types";

type PreviewMedia = Pick<MediaItem, "url" | "type" | "durationSec">;

interface PreviewProps {
  account: Pick<ComposerAccount, "name" | "handle">;
  text: string;
  title: string;
  media: PreviewMedia[];
  format: PostFormat;
}

function handleOf(account: PreviewProps["account"]): string {
  const raw = account.handle ?? account.name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return raw.replace(/^@/, "");
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-full bg-good-soft font-semibold text-good", className)}>
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/** Text with links highlighted, the way the platforms show them. */
function RichText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+|#[\p{L}\p{N}_]+)/gu);
  return (
    <p className={cn("break-words whitespace-pre-wrap", className)}>
      {parts.map((part, i) =>
        /^(https?:\/\/|#)/.test(part) ? (
          <span key={i} className="text-accent-text">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </p>
  );
}

function MediaGrid({ media, className }: { media: PreviewMedia[]; className?: string }) {
  if (media.length === 0) return null;
  const shown = media.slice(0, 4);
  return (
    <div className={cn("grid gap-0.5 overflow-hidden", shown.length > 1 ? "grid-cols-2" : "grid-cols-1", className)}>
      {shown.map((m, i) => (
        <div key={`${m.url}-${i}`} className={cn("relative", shown.length === 3 && i === 0 && "row-span-2")}>
          <MediaThumb item={m} rounded={false} className={cn("size-full", shown.length === 1 ? "aspect-[4/3]" : "aspect-square")} />
          {i === 3 && media.length > 4 ? (
            <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-lg font-semibold text-white">+{media.length - 4}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** A phone-shaped 9:16 frame with the media full-bleed (Stories, Reels, Shorts). */
function VerticalFrame({ media, empty, children }: { media: PreviewMedia | undefined; empty: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[15rem]">
      <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-neutral-900 text-white shadow-sm">
        {media ? (
          <MediaThumb item={media} rounded={false} className="absolute inset-0 size-full" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-white/70">{empty}</div>
        )}
        {children}
      </div>
    </div>
  );
}

/** Instagram and Facebook Stories: progress bar, avatar and name on top, no caption. */
function StoryPreview({ account, media, platform }: Pick<PreviewProps, "account" | "media"> & { platform: Platform }) {
  const name = platform === "instagram" ? handleOf(account) : account.name;
  return (
    <VerticalFrame media={media[0]} empty="A Story needs one photo or one video">
      <div className="absolute inset-x-0 top-0 bg-linear-to-b from-black/60 to-transparent px-2.5 pt-2 pb-6" aria-hidden>
        <div className="h-0.5 overflow-hidden rounded-full bg-white/35">
          <div className="h-full w-2/5 rounded-full bg-white" />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <Avatar name={account.name} className="size-7 text-xs ring-2 ring-white/80" />
          <span className="truncate text-xs font-semibold">{name}</span>
          <span className="text-xs text-white/70">now</span>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 px-2.5 pb-2.5" aria-hidden>
        <span className="flex-1 truncate rounded-full border border-white/50 px-3 py-1.5 text-[11px] text-white/80">
          {platform === "instagram" ? "Send message" : "Reply…"}
        </span>
        <Heart className="size-5" />
        <Send className="size-5" />
      </div>
    </VerticalFrame>
  );
}

/** Instagram Reels and YouTube Shorts: vertical video, actions on the right, caption or title at the bottom. */
function VerticalVideoPreview({ account, text, title, media, platform }: Omit<PreviewProps, "format"> & { platform: Platform }) {
  const video = media.find((m) => m.type === "video");
  const youtube = platform === "youtube";
  const caption = youtube ? title.trim() : text.trim();
  return (
    <VerticalFrame media={video} empty={youtube ? "A Short needs one vertical or square video" : "A Reel needs one video"}>
      <span className="absolute top-2.5 left-3 text-sm font-semibold drop-shadow" aria-hidden>
        {youtube ? "Shorts" : "Reels"}
      </span>
      <div className="absolute right-2 bottom-20 flex flex-col items-center gap-4 drop-shadow" aria-hidden>
        {youtube ? <ThumbsUp className="size-5" /> : <Heart className="size-5" />}
        {youtube ? <ThumbsDown className="size-5" /> : null}
        <MessageCircle className="size-5" />
        {youtube ? <Share2 className="size-5" /> : <Send className="size-5" />}
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 to-transparent px-3 pt-8 pb-3">
        <div className="flex items-center gap-2">
          <Avatar name={account.name} className="size-6 text-[10px]" />
          <span className="truncate text-xs font-semibold">{youtube ? account.name : handleOf(account)}</span>
        </div>
        {caption ? (
          <RichText text={caption} className="mt-1.5 line-clamp-2 pr-8 text-xs" />
        ) : youtube ? (
          <p className="mt-1.5 text-xs text-white/70">Add a title</p>
        ) : null}
      </div>
    </VerticalFrame>
  );
}

function InstagramPreview(props: PreviewProps) {
  if (props.format === "story") return <StoryPreview account={props.account} media={props.media} platform="instagram" />;
  if (props.format === "reel") return <VerticalVideoPreview {...props} platform="instagram" />;
  return <InstagramFeedPreview {...props} />;
}

function InstagramFeedPreview({ account, text, media }: PreviewProps) {
  const handle = handleOf(account);
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface text-[13px] text-ink">
      <div className="flex items-center gap-2 px-3 py-2">
        <Avatar name={account.name} className="size-7 text-xs" />
        <span className="font-semibold">{handle}</span>
      </div>
      {media.length > 0 ? (
        <div className="relative">
          <MediaThumb item={media[0]} rounded={false} className="aspect-[4/5] w-full" />
          {media.length > 1 ? (
            <span className="absolute top-2 right-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white">1/{media.length}</span>
          ) : null}
        </div>
      ) : (
        <div className="flex aspect-[4/5] items-center justify-center bg-surface-2 text-xs text-ink-3">Instagram needs an image or video</div>
      )}
      <div className="flex gap-3 px-3 pt-2 text-ink" aria-hidden>
        <Heart className="size-5" />
        <MessageCircle className="size-5" />
        <Send className="size-5" />
      </div>
      <div className="px-3 pt-1.5 pb-3">
        <span className="font-semibold">{handle}</span> <RichText text={text} className="inline line-clamp-4" />
      </div>
    </div>
  );
}

function FacebookPreview({ account, text, media, format }: PreviewProps) {
  if (format === "story") return <StoryPreview account={account} media={media} platform="facebook" />;
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface text-sm text-ink">
      <div className="flex items-center gap-2 px-3 pt-3">
        <Avatar name={account.name} className="size-9 text-sm" />
        <div className="leading-tight">
          <p className="font-semibold">{account.name}</p>
          <p className="flex items-center gap-1 text-xs text-ink-2">
            Just now · <Globe aria-hidden className="size-3" />
          </p>
        </div>
      </div>
      {text.trim() ? <RichText text={text} className="line-clamp-6 px-3 pt-2 pb-3" /> : <div className="h-3" />}
      <MediaGrid media={media} />
      <div className="flex justify-around border-t border-line py-2 text-xs text-ink-2" aria-hidden>
        <span className="inline-flex items-center gap-1">
          <ThumbsUp className="size-4" /> Like
        </span>
        <span className="inline-flex items-center gap-1">
          <MessageCircle className="size-4" /> Comment
        </span>
        <span className="inline-flex items-center gap-1">
          <Send className="size-4" /> Share
        </span>
      </div>
    </div>
  );
}

function YouTubePreview(props: PreviewProps) {
  if (props.format === "short") return <VerticalVideoPreview {...props} platform="youtube" />;
  const { account, text, title, media } = props;
  const video = media.find((m) => m.type === "video");
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface text-sm text-ink">
      {video ? (
        <MediaThumb item={video} rounded={false} className="aspect-video w-full" />
      ) : (
        <div className="flex aspect-video items-center justify-center bg-surface-2 text-xs text-ink-3">YouTube needs a video</div>
      )}
      <div className="flex gap-2.5 p-3">
        <Avatar name={account.name} className="size-8 text-xs" />
        <div className="min-w-0">
          <p className="line-clamp-2 font-semibold">{title.trim() || <span className="text-ink-3">Add a title</span>}</p>
          <p className="text-xs text-ink-2">{account.name} · 0 views · just now</p>
          {text.trim() ? <RichText text={text} className="mt-1.5 line-clamp-3 text-xs text-ink-2" /> : null}
        </div>
      </div>
    </div>
  );
}

function XPreview({ account, text, media }: PreviewProps) {
  return (
    <div className="flex gap-2.5 rounded-lg border border-line bg-surface p-3 text-sm text-ink">
      <Avatar name={account.name} className="size-9 text-sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate">
          <span className="font-semibold">{account.name}</span> <span className="text-ink-2">@{handleOf(account)} · now</span>
        </p>
        {text.trim() ? <RichText text={text} className="mt-0.5" /> : null}
        <MediaGrid media={media.filter((m) => m.type === "image")} className="mt-2 rounded-xl border border-line" />
        <div className="mt-2 flex gap-8 text-ink-2" aria-hidden>
          <MessageCircle className="size-4" />
          <Repeat2 className="size-4" />
          <Heart className="size-4" />
        </div>
      </div>
    </div>
  );
}

const PREVIEW: Record<Platform, (props: PreviewProps) => ReactNode> = {
  instagram: InstagramPreview,
  facebook: FacebookPreview,
  youtube: YouTubePreview,
  x: XPreview,
};

/**
 * A rough look at the post on each selected platform: simple stand-ins for
 * each platform's layout, not copies. Shown with the first selected account.
 */
export function Previews({
  platforms,
  accountsByPlatform,
  text,
  overrides,
  media,
}: {
  platforms: Platform[];
  accountsByPlatform: Partial<Record<Platform, Pick<ComposerAccount, "id" | "name" | "handle">[]>>;
  text: string;
  overrides: Post["overrides"];
  media: PreviewMedia[];
}) {
  if (platforms.length === 0) {
    return <p className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-ink-2">Pick an account to see a preview.</p>;
  }
  return (
    <div className="flex flex-col gap-5">
      {platforms.map((p) => {
        const accounts = accountsByPlatform[p] ?? [];
        const first = accounts[0] ?? { id: p, name: PLATFORM_INFO[p].name, handle: null };
        const Preview = PREVIEW[p];
        const format = formatOf(overrides, p);
        const label = formatRule(p, format).label;
        return (
          <section key={p} aria-label={`${PLATFORM_INFO[p].name} ${label} preview`} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
              <PlatformIcon platform={p} size={16} />
              <span className="font-medium text-ink">
                {PLATFORM_INFO[p].name}
                {format !== "post" ? ` ${label}` : ""}
              </span>
              <span>
                to {accounts.map((a) => a.name).join(", ") || "no account"}
              </span>
            </div>
            <Preview account={first} text={effectiveText({ text, overrides }, p)} title={overrides[p]?.title ?? ""} media={media} format={format} />
          </section>
        );
      })}
    </div>
  );
}
