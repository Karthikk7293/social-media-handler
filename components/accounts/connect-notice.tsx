import Link from "next/link";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { safeErrorText } from "@/server/platforms/google-x-mapping";
import { EARLY_ACCESS_HREF, SIGN_IN_TO_CONNECT_HREF, setupHref, type AccountsAudience } from "@/lib/accounts-ui";
import { PLATFORM_INFO, isPlatform } from "@/lib/platforms/meta";
import type { Platform } from "@/lib/types";

type SearchParams = Record<string, string | string[] | undefined>;

interface Notice {
  tone: "good" | "bad";
  title: string;
  body?: string;
  /** App pages only. */
  links?: { href: string; label: string }[];
}

function first(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : Array.isArray(value) ? (value[0] ?? null) : null;
}

/**
 * Turns the connect flow's redirect query (?connected= / ?error=) into a message. Unknown values show nothing.
 * `canSetup`: the viewer may open the Setup page, so key names and Setup links are worth showing.
 */
export function noticeFrom(
  params: SearchParams,
  opts: { xReadsOn: boolean; keysFor: (p: Platform) => readonly string[]; audience: AccountsAudience; canSetup: boolean },
): Notice | null {
  const rawPlatform = first(params.platform) ?? first(params.connected);
  const platform = isPlatform(rawPlatform) ? rawPlatform : null;
  const name = platform ? PLATFORM_INFO[platform].name : "The platform";
  const countRaw = Number(first(params.count));
  const count = Number.isInteger(countRaw) && countRaw > 0 && countRaw <= 100 ? countRaw : 1;

  if (first(params.connected) && platform) {
    const what = count > 1 ? `${count} ${name} accounts connected` : `${name} account connected`;
    const body =
      platform === "x" && !opts.xReadsOn
        ? opts.canSetup
          ? "Posting to X works now. Live X analytics and mentions stay on demo data until X_ENABLE_READS=true, because X charges per post read."
          : "Posting to X works now. X analytics and mentions stay on demo data, because X charges per post read."
        : "The first sync is running in the background; numbers appear within a minute or two.";
    return { tone: "good", title: `${what}.`, body };
  }

  switch (first(params.error)) {
    case null:
      return null;
    case "denied":
      return { tone: "bad", title: `Connecting ${name} was cancelled.`, body: "Nothing changed. Try again whenever you're ready." };
    case "state":
      return {
        tone: "bad",
        title: "That connection attempt expired.",
        body: "It took longer than 10 minutes, or was started in another browser, tab or account. Please try again.",
      };
    case "keys":
      if (!opts.canSetup) return { tone: "bad", title: `Connecting ${name} isn't available on this app yet.` };
      return {
        tone: "bad",
        title: `The ${name} app keys are missing.`,
        body: platform ? `Add ${opts.keysFor(platform).join(" and ")} to the environment, redeploy, then connect again.` : undefined,
        links: [{ href: setupHref(platform ?? undefined), label: "Open the Setup page" }],
      };
    case "demo":
      // A signed-in user only gets here from an old link.
      if (opts.audience === "user") return null;
      if (opts.audience === "visitor") {
        return {
          tone: "bad",
          title: "Sign in to connect your accounts.",
          body: "The demo only shows sample data, so nothing can be connected here.",
          links: [
            { href: SIGN_IN_TO_CONNECT_HREF, label: "Sign in" },
            { href: EARLY_ACCESS_HREF, label: "Join early access" },
          ],
        };
      }
      return {
        tone: "bad",
        title: "Accounts can't be connected in the demo workspace.",
        body: "Set up sign-in, MongoDB and the token encryption key on the Setup page first.",
        links: [{ href: setupHref(), label: "Open the Setup page" }],
      };
    case "connect": {
      const detail = first(params.message);
      return {
        tone: "bad",
        title: `${name} couldn't be connected.`,
        body: detail ? safeErrorText(detail, "", 200) || undefined : "Please try again.",
      };
    }
    default:
      return null;
  }
}

export function ConnectNotice({ notice }: { notice: Notice }) {
  const good = notice.tone === "good";
  return (
    <div
      role={good ? "status" : "alert"}
      className={
        good
          ? "mb-6 flex items-start gap-3 rounded-xl border border-good/30 bg-good-soft p-4 text-sm text-ink"
          : "mb-6 flex items-start gap-3 rounded-xl border border-bad/30 bg-bad-soft p-4 text-sm text-ink"
      }
    >
      {good ? (
        <CircleCheck className="mt-0.5 size-4 shrink-0 text-good" aria-hidden />
      ) : (
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-bad" aria-hidden />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{notice.title}</p>
        {notice.body ? <p className="mt-0.5 break-words text-ink-2">{notice.body}</p> : null}
        {notice.links?.length ? (
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {notice.links.map((link) => (
              <Link key={link.href} href={link.href} className="font-medium text-accent-text underline underline-offset-2">
                {link.label}
              </Link>
            ))}
          </p>
        ) : null}
      </div>
      <Link href="/accounts" replace scroll={false} className="-m-1 rounded-md p-1 text-ink-3 hover:bg-surface hover:text-ink" aria-label="Dismiss">
        <X className="size-4" aria-hidden />
      </Link>
    </div>
  );
}
