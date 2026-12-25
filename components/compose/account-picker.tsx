"use client";

import Link from "next/link";
import { Check, CircleAlert, Plug } from "lucide-react";
import { DemoBadge } from "@/components/ui/demo-badge";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import { platformOfAccountId } from "@/lib/posts/targets";
import type { AccountId } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { ComposerAccount, ComposerPlatform } from "./types";

function handleText(handle: string | null): string | null {
  if (!handle) return null;
  return handle.startsWith("@") ? handle : `@${handle}`;
}

function AccountToggle({
  account,
  pressed,
  onToggle,
  unavailable = false,
}: {
  account: Pick<ComposerAccount, "id" | "name" | "handle" | "status">;
  pressed: boolean;
  onToggle: () => void;
  unavailable?: boolean;
}) {
  const handle = handleText(account.handle);
  const needsReconnect = account.status === "error";
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onToggle}
      className={cn(
        "flex min-h-11 items-center gap-2 rounded-lg border px-3 py-1.5 text-left text-sm transition-colors",
        pressed ? "border-accent bg-accent-soft text-ink" : "border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-4 shrink-0 items-center justify-center rounded border",
          pressed ? "border-accent bg-accent text-accent-ink" : "border-line-strong bg-surface",
        )}
      >
        {pressed ? <Check className="size-3" strokeWidth={3} /> : null}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium text-ink">{account.name}</span>
        {handle || unavailable || needsReconnect ? (
          <span className="block truncate text-xs text-ink-2">
            {unavailable ? "Not connected any more: untick it" : needsReconnect ? "Needs reconnecting" : handle}
          </span>
        ) : null}
      </span>
      {needsReconnect || unavailable ? <CircleAlert aria-hidden className="size-4 shrink-0 text-bad" /> : null}
    </button>
  );
}

/**
 * Account toggles grouped by platform. In a live workspace a platform
 * without a connected account shows a link to connect one; in the demo
 * workspace the demo accounts are selectable (posting is simulated).
 */
export function AccountPicker({
  platforms,
  selected,
  onChange,
  demo,
  visitor,
}: {
  platforms: ComposerPlatform[];
  selected: AccountId[];
  onChange: (next: AccountId[]) => void;
  demo: boolean;
  /** A visitor trying the demo of a live app (sign in, rather than add keys). */
  visitor: boolean;
}) {
  const known = new Set(platforms.flatMap((p) => p.accounts.map((a) => a.id)));
  const toggle = (id: AccountId) => onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
        Post to
        {demo ? (
          visitor ? (
            <DemoBadge href="/login" reason="Sample accounts. Posting is simulated. Sign in to connect your own accounts." />
          ) : (
            <DemoBadge
              href="/setup#auth"
              reason="Demo accounts. Posting is simulated until sign-in, MongoDB and the encryption key are added and accounts are connected."
            />
          )
        ) : null}
      </legend>
      {platforms.map((p) => {
        const info = PLATFORM_INFO[p.platform];
        const orphans = selected.filter((id) => !known.has(id) && platformOfAccountId(id) === p.platform);
        const canPick = demo || p.livePublishing;
        const count = p.accounts.filter((a) => selected.includes(a.id)).length + orphans.length;
        return (
          <div key={p.platform} className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="flex w-36 shrink-0 items-center gap-2 pt-2.5 text-sm font-medium text-ink">
              <PlatformIcon platform={p.platform} size={20} />
              {info.name}
              {count > 0 ? <span className="text-xs font-normal text-ink-2">({count})</span> : null}
            </div>
            <div className="flex min-w-0 flex-1 flex-wrap gap-2">
              {canPick
                ? p.accounts.map((account) => (
                    <AccountToggle key={account.id} account={account} pressed={selected.includes(account.id)} onToggle={() => toggle(account.id)} />
                  ))
                : null}
              {orphans.map((id) => (
                <AccountToggle
                  key={id}
                  account={{ id, name: id.slice(id.indexOf(":") + 1), handle: null, status: "error" }}
                  pressed
                  unavailable
                  onToggle={() => toggle(id)}
                />
              ))}
              {!canPick ? (
                <div className="flex min-h-11 flex-wrap items-center gap-2 rounded-lg border border-dashed border-line px-3 py-1.5 text-sm text-ink-2">
                  <Plug aria-hidden className="size-4" />
                  {p.state === "needs-app-keys" ? `Add the ${info.name} app keys first.` : `No ${info.name} account connected.`}
                  <Link href="/accounts?connect=1" className="font-medium text-accent-text underline underline-offset-2">
                    Connect an account
                  </Link>
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </fieldset>
  );
}
