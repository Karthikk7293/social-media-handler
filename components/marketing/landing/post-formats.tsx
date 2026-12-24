import { Inbox } from "lucide-react";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import type { Platform } from "@/lib/types";
import { SectionHeading } from "./section-heading";

interface PlatformFormats {
  platform: Platform;
  /** Overrides the platform's name where the account type matters. */
  name?: string;
  formats: string[];
  inbox: string;
}

/** Only what the app does today. */
const MATRIX: PlatformFormats[] = [
  {
    platform: "instagram",
    formats: ["Posts", "Carousels of up to 10", "Reels", "Stories"],
    inbox: "Comments and DMs",
  },
  {
    platform: "facebook",
    name: "Facebook Pages",
    formats: ["Posts", "Photos", "Videos", "Stories"],
    inbox: "Comments and Messenger",
  },
  {
    platform: "youtube",
    formats: ["Videos", "Shorts"],
    inbox: "Comments",
  },
  {
    platform: "x",
    formats: ["Posts, with up to 4 images"],
    inbox: "Mentions",
  },
];

export function PostFormats() {
  return (
    <section aria-labelledby="formats-title">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
        <SectionHeading
          id="formats-title"
          eyebrow="Platforms"
          title="What you can post where"
          lead="Each platform's own formats, from one composer. Replies come back to the same inbox."
          className="reveal"
        />
        <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MATRIX.map((m) => {
            const name = m.name ?? PLATFORM_INFO[m.platform].name;
            return (
              <li key={m.platform} className="reveal flex flex-col rounded-2xl border border-line bg-surface p-5">
                <h3 className="flex items-center gap-2.5 font-semibold">
                  <PlatformIcon platform={m.platform} size={28} className="rounded-lg" />
                  {name}
                </h3>
                <p className="mt-5 text-xs font-medium tracking-wide text-ink-3 uppercase">Publish</p>
                <ul className="mt-2 mb-5 flex flex-wrap gap-1.5" aria-label={`What you can publish on ${name}`}>
                  {m.formats.map((f) => (
                    <li key={f} className="rounded-full border border-line bg-plane px-2.5 py-1 text-sm">
                      {f}
                    </li>
                  ))}
                </ul>
                <p className="mt-auto flex items-start gap-2 border-t border-line pt-4 text-sm text-ink-2">
                  <Inbox className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
                  <span>
                    <span className="font-medium text-ink">Inbox:</span> {m.inbox}
                  </span>
                </p>
              </li>
            );
          })}
        </ul>
        <p className="reveal mt-6 text-center text-sm text-ink-2">
          The inbox collects Instagram comments and DMs, Facebook comments and Messenger, YouTube comments and X mentions.
        </p>
      </div>
    </section>
  );
}
