import Link from "next/link";
import { Info, LogIn, Plug, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { EARLY_ACCESS_HREF, SIGN_IN_TO_CONNECT_HREF, setupHref, type AccountsAudience } from "@/lib/accounts-ui";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import type { Platform, PlatformMode } from "@/lib/types";
import { AccountRow } from "./account-row";
import { SetupSteps } from "./setup-steps";

/** Platform-specific facts shown under every section, whatever its state. */
const NOTES: Record<Platform, string[]> = {
  instagram: [
    "Needs an Instagram professional account (Business or Creator).",
    "To add another account, select Add account and sign in to that account when Instagram asks.",
  ],
  facebook: ["Every Facebook Page you allow becomes its own account here."],
  youtube: ["To add another channel, pick its Google account or brand account in Google's account chooser."],
  x: [
    "Posting works as soon as an account is connected. Live X analytics and mentions also need X_ENABLE_READS=true, because X charges for every post read (about $0.005 each).",
    "X connects whichever account is signed in on x.com in this browser. To add another account, switch accounts on x.com first, then select Add account.",
  ],
};

/** The developer-app steps: redirect URI, which env vars are set (names only), permissions. */
export interface PlatformSetup {
  redirectUri: string;
  env: { name: string; set: boolean }[];
  scopes: string[];
}

const linkClass = "font-medium text-accent-text underline underline-offset-2";

export function PlatformSection({
  platform,
  mode,
  audience,
  setup,
  xReadsOn,
}: {
  platform: Platform;
  mode: PlatformMode;
  audience: AccountsAudience;
  /** Only for people who may see the Setup page (admins, or everyone before the app is configured); null hides it. */
  setup: PlatformSetup | null;
  xReadsOn: boolean;
}) {
  const info = PLATFORM_INFO[platform];
  const headingId = `accounts-${platform}`;
  const whyDisabledId = `accounts-${platform}-why`;
  const connectHref = `/api/connect/${platform}`;
  // Where a Demo badge leads: the Setup card if they can fix it there, otherwise this card.
  const fixHref = setup ? setupHref(platform) : `/accounts#${platform}`;
  const syncDisabledReason =
    platform === "x" && !xReadsOn
      ? setup
        ? "X reads are paid; set X_ENABLE_READS=true to sync live X numbers."
        : "X reads are paid and switched off on this app, so X numbers can't be synced."
      : null;
  const steps = setup ? <SetupSteps platform={platform} env={setup.env} redirectUri={setup.redirectUri} scopes={setup.scopes} /> : null;

  let badge: React.ReactNode;
  let action: React.ReactNode = null;
  let body: React.ReactNode;

  switch (mode.state) {
    case "demo": {
      const visitor = audience === "visitor";
      const sample = `Sample ${info.name} ${mode.displayAccounts.length === 1 ? "account" : "accounts"}`;
      badge = <DemoBadge reason={mode.reason} href={visitor ? SIGN_IN_TO_CONNECT_HREF : fixHref} />;
      // A visitor trying the demo signs in to connect; nothing here starts a connection or asks for keys.
      action = visitor ? (
        <Link href={SIGN_IN_TO_CONNECT_HREF} className={buttonClass("secondary", "sm")}>
          <LogIn className="size-3.5" aria-hidden />
          Sign in to connect
        </Link>
      ) : (
        <Button variant="secondary" size="sm" disabled aria-describedby={whyDisabledId}>
          <Plus className="size-3.5" aria-hidden />
          Add account
        </Button>
      );
      body = (
        <>
          <p id={whyDisabledId} className="mb-4 text-sm text-ink-2">
            {visitor ? (
              <>
                {sample} from the demo.{" "}
                <Link href={SIGN_IN_TO_CONNECT_HREF} className={linkClass}>
                  Sign in
                </Link>{" "}
                to connect your own, or{" "}
                <Link href={EARLY_ACCESS_HREF} className={linkClass}>
                  join early access
                </Link>{" "}
                if you don&apos;t have an invite yet.
              </>
            ) : (
              <>
                {sample} from the demo workspace. Connecting your own needs sign-in, MongoDB and the token encryption key first, so these
                buttons are off.
              </>
            )}
          </p>
          <ul className="divide-y divide-line">
            {mode.displayAccounts.map((account) => (
              <AccountRow key={account.id} account={account} demo syncDisabledReason={null} />
            ))}
          </ul>
          {steps ? (
            <details className="group mt-5 rounded-lg border border-line">
              <summary className="cursor-pointer list-none rounded-lg px-4 py-3 text-sm font-medium text-ink hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden className="inline-block transition-transform group-open:rotate-90">
                    ›
                  </span>
                  How to connect {info.name}
                </span>
              </summary>
              <div className="border-t border-line px-4 py-4">{steps}</div>
            </details>
          ) : null}
        </>
      );
      break;
    }

    case "needs-app-keys":
      // Only an admin can add the keys; everyone else just learns it isn't available yet.
      badge = <DemoBadge reason={setup ? mode.reason : `Demo data. Connecting ${info.name} isn't available on this app yet.`} href={fixHref} />;
      action = (
        <Button variant="secondary" size="sm" disabled aria-describedby={whyDisabledId}>
          <Plus className="size-3.5" aria-hidden />
          Add account
        </Button>
      );
      body = steps ? (
        <>
          <p id={whyDisabledId} className="mb-4 text-sm text-ink-2">
            Add the {info.name} app keys to connect your accounts. Until then, {info.name} shows demo data.
          </p>
          {steps}
        </>
      ) : (
        <p id={whyDisabledId} className="text-sm text-ink-2">
          Connecting {info.name} isn&apos;t available on this app yet. Until it is, {info.name} shows demo data.
        </p>
      );
      break;

    case "not-connected":
      badge = <DemoBadge reason={mode.reason} href={`/accounts#${platform}`} />;
      body = (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong p-5">
          <div>
            <p className="text-sm font-semibold text-ink">No {info.name} account connected yet</p>
            <p className="mt-0.5 text-sm text-ink-2">
              Until you connect one, {info.name} analytics{platform === "x" ? "" : " and inbox"} show demo data.
            </p>
          </div>
          {/* Plain link: the connect route redirects to the platform's consent screen. */}
          <a href={connectHref} className={buttonClass("primary", "md")}>
            <Plug className="size-4" aria-hidden />
            Connect {info.name}
          </a>
        </div>
      );
      break;

    case "connected": {
      const count = mode.accounts.length;
      badge = (
        <>
          <Badge tone="good">
            {count} connected
          </Badge>
          {!mode.liveData ? <DemoBadge reason={mode.reason} href={fixHref} /> : null}
        </>
      );
      action = (
        <a href={`${connectHref}?add=1`} className={buttonClass("secondary", "sm")}>
          <Plus className="size-3.5" aria-hidden />
          Add {info.name} account
        </a>
      );
      body = (
        <ul className="divide-y divide-line">
          {mode.accounts.map((account) => (
            <AccountRow key={account.id} account={account} demo={false} syncDisabledReason={syncDisabledReason} />
          ))}
        </ul>
      );
      break;
    }
  }

  return (
    // The id is the anchor for /accounts#instagram (the Add account pop-up's "Manage" links).
    <Card id={platform} aria-labelledby={headingId} className="flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <PlatformIcon platform={platform} size={28} className="rounded-lg" />
          <h2 id={headingId} className="text-base font-semibold text-ink">
            {info.name}
          </h2>
          {badge}
        </div>
        {action}
      </header>
      <div className="flex-1 p-5">{body}</div>
      <footer className="flex flex-col gap-1.5 border-t border-line px-5 py-3.5 text-xs text-ink-2">
        {NOTES[platform].map((note) => (
          <p key={note} className="flex gap-2">
            <Info className="mt-px size-3.5 shrink-0 text-ink-3" aria-hidden />
            <span>{note}</span>
          </p>
        ))}
      </footer>
    </Card>
  );
}
