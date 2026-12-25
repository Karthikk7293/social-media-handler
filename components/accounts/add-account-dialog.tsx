"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { CircleAlert, KeyRound, LoaderCircle, Lock, Plug, Plus, Settings2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { PlatformIcon } from "@/components/ui/platform-icon";
import type { AddAccountData, AddAccountOption } from "@/lib/accounts-ui";
import type { Platform } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The "Add account" pop-up, one for the whole app. The app layout renders the
 * provider with server-computed options (lib/accounts-ui.ts); anything inside
 * can open it with <AddAccountButton/> or useAddAccount(), and any app URL with
 * ?connect=1 opens it on arrival (the param is removed again on close, without
 * a reload).
 */

/** Query param that opens the pop-up, e.g. /accounts?connect=1. */
export const CONNECT_PARAM = "connect";

interface AddAccountContextValue {
  /** Opens the pop-up. Focus returns to `returnFocusTo` (or the focused element) when it closes. */
  open: (returnFocusTo?: HTMLElement | null) => void;
}

const AddAccountContext = createContext<AddAccountContextValue | null>(null);

/** Null outside the app layout (e.g. on the public site). */
export function useAddAccount(): AddAccountContextValue | null {
  return useContext(AddAccountContext);
}

function stripConnectParam() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has(CONNECT_PARAM)) return;
  params.delete(CONNECT_PARAM);
  const query = params.toString();
  // Next.js syncs the router with native history calls: no request, no reload.
  window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
}

export function AddAccountProvider({ data, children }: { data: AddAccountData; children: ReactNode }) {
  const searchParams = useSearchParams();
  const fromUrl = searchParams.get(CONNECT_PARAM) === "1";
  const [open, setOpen] = useState(fromUrl);
  // Opens when ?connect=1 appears (on arrival or after a client navigation).
  // Adjusting state while rendering, React's pattern for reacting to a prop change.
  const [seenFromUrl, setSeenFromUrl] = useState(fromUrl);
  if (fromUrl !== seenFromUrl) {
    setSeenFromUrl(fromUrl);
    if (fromUrl) setOpen(true);
  }

  const returnFocusRef = useRef<HTMLElement | null>(null);
  /** Set when a link inside navigates: the next page owns focus and scroll, so don't pull either back. */
  const navigatingRef = useRef(false);

  const value = useMemo<AddAccountContextValue>(
    () => ({
      open: (returnFocusTo) => {
        returnFocusRef.current = returnFocusTo ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
        navigatingRef.current = false;
        setOpen(true);
      },
    }),
    [],
  );

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) stripConnectParam();
  };

  return (
    <AddAccountContext.Provider value={value}>
      {children}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <AddAccountContent
          data={data}
          onNavigate={() => {
            navigatingRef.current = true;
            onOpenChange(false);
          }}
          onCloseAutoFocus={(event) => {
            // Radix would focus its own trigger; ours live elsewhere, so put focus back by hand.
            event.preventDefault();
            const target = returnFocusRef.current;
            returnFocusRef.current = null;
            if (navigatingRef.current) {
              navigatingRef.current = false;
              return;
            }
            if (target?.isConnected) target.focus({ preventScroll: true });
          }}
        />
      </Dialog>
    </AddAccountContext.Provider>
  );
}

/**
 * Opens the pop-up. Outside the app layout it falls back to a link to
 * /accounts?connect=1, which opens it there.
 */
export function AddAccountButton({
  variant = "primary",
  size = "md",
  className,
  label = "Add account",
  onBeforeOpen,
  returnFocusTo,
}: {
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
  className?: string;
  label?: string;
  /** Runs first, e.g. to close the mobile menu the button sits in. */
  onBeforeOpen?: () => void;
  /** Where focus goes when the pop-up closes, if not this button (e.g. it's about to unmount). */
  returnFocusTo?: { current: HTMLElement | null };
}) {
  const ctx = useAddAccount();
  const content = (
    <>
      <Plus className={size === "sm" ? "size-3.5" : "size-4"} aria-hidden />
      {label}
    </>
  );

  if (!ctx) {
    return (
      <Link href={`/accounts?${CONNECT_PARAM}=1`} className={buttonClass(variant, size, className)}>
        {content}
      </Link>
    );
  }

  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      aria-haspopup="dialog"
      onClick={(event) => {
        onBeforeOpen?.();
        ctx.open(returnFocusTo?.current ?? event.currentTarget);
      }}
    >
      {content}
    </Button>
  );
}

/** The pop-up's demo notice: it says why every Connect button is off. */
const DEMO_NOTICE_ID = "add-account-demo";

/** A plain left click: the browser navigates in this tab (not a new tab or window). */
function isPlainClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function AddAccountContent({
  data,
  onNavigate,
  onCloseAutoFocus,
}: {
  data: AddAccountData;
  /** A link inside is taking the user to another app page. */
  onNavigate: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  // The platform whose connect link was followed: the page is leaving for its consent screen.
  const [leavingFor, setLeavingFor] = useState<Platform | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Coming back with the browser's Back button can restore this page from the
  // back/forward cache, spinner and all; clear it.
  useEffect(() => {
    const reset = () => setLeavingFor(null);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const { notice } = data;

  return (
    <DialogContent
      title="Add an account"
      description={data.description}
      size="lg"
      sheet
      onCloseAutoFocus={onCloseAutoFocus}
      onOpenAutoFocus={(event) => {
        // Start on the first thing you can do, not on the close button.
        const first = bodyRef.current?.querySelector<HTMLElement>("[data-autofocus]");
        if (first) {
          event.preventDefault();
          first.focus();
        }
      }}
    >
      <div ref={bodyRef}>
        {notice ? (
          <div id={DEMO_NOTICE_ID} className="mb-4 flex items-start gap-3 rounded-lg border border-warn/50 bg-warn-soft p-3 text-sm text-ink">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-ink" aria-hidden />
            <div className="min-w-0">
              <p className="font-medium">{notice.title}</p>
              <p className="mt-0.5 text-ink-2">{notice.body}</p>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {notice.links.map((link, i) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    {...(i === 0 ? { "data-autofocus": true } : {})}
                    onClick={(event) => isPlainClick(event) && onNavigate()}
                    className="inline-flex font-medium text-accent-text underline underline-offset-2"
                  >
                    {link.label}
                  </Link>
                ))}
              </p>
            </div>
          </div>
        ) : null}

        <ul aria-label="Platforms" className="-my-1 divide-y divide-line">
          {data.options.map((option, i) => (
            <PlatformRow
              key={option.platform}
              option={option}
              disabledReasonId={notice ? DEMO_NOTICE_ID : null}
              autoFocus={!data.demo && i === data.options.findIndex((o) => o.action.kind !== "disabled")}
              leaving={leavingFor === option.platform}
              onLeave={() => setLeavingFor(option.platform)}
              onNavigate={onNavigate}
            />
          ))}
        </ul>

        <p className="mt-4 flex items-start gap-2 border-t border-line pt-4 text-xs text-ink-2">
          <Lock className="mt-px size-3.5 shrink-0 text-ink-3" aria-hidden />
          <span>
            You sign in on each platform&apos;s own page, so your password never reaches this app. Access tokens are stored
            encrypted, and you can disconnect an account at any time.
          </span>
        </p>
      </div>
    </DialogContent>
  );
}

function StatusBadge({ option }: { option: AddAccountOption }) {
  switch (option.state) {
    case "demo":
      return <Badge tone="warn">Demo</Badge>;
    case "needs-app-keys":
      return <Badge>{option.action.kind === "keys" ? "Keys needed" : "Not available yet"}</Badge>;
    case "not-connected":
      return <Badge>Not connected</Badge>;
    case "connected":
      return (
        <>
          <Badge tone="good">{option.connected} connected</Badge>
          {option.needsAttention > 0 ? <Badge tone="bad">{option.needsAttention} need attention</Badge> : null}
        </>
      );
  }
}

function PlatformRow({
  option,
  disabledReasonId,
  autoFocus,
  leaving,
  onLeave,
  onNavigate,
}: {
  option: AddAccountOption;
  /** The element that explains a disabled action, when it's the pop-up's notice rather than the row's own note. */
  disabledReasonId: string | null;
  autoFocus: boolean;
  leaving: boolean;
  onLeave: () => void;
  onNavigate: () => void;
}) {
  const headingId = `add-account-${option.platform}`;
  const noteId = `add-account-${option.platform}-note`;
  const { action } = option;
  const focusProps = autoFocus ? { "data-autofocus": true } : {};

  // Connect links leave the app for the platform's consent screen: a plain <a>, not <Link>.
  const onLeaveClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isPlainClick(event)) onLeave();
  };
  // Links to other app pages close the pop-up, unless they open in a new tab.
  const onPageLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isPlainClick(event)) onNavigate();
  };

  let actions: ReactNode;
  switch (action.kind) {
    case "disabled":
      actions = (
        <Button variant="secondary" size="sm" disabled aria-describedby={disabledReasonId ?? (option.note ? noteId : undefined)}>
          <Plug className="size-3.5" aria-hidden />
          {action.label}
        </Button>
      );
      break;
    case "keys":
      actions = (
        <Link href={action.href} onClick={onPageLinkClick} className={buttonClass("secondary", "sm")} {...focusProps}>
          <KeyRound className="size-3.5" aria-hidden />
          {action.label}
        </Link>
      );
      break;
    case "connect":
      actions = (
        <a
          href={action.href}
          onClick={onLeaveClick}
          aria-label={`Connect ${option.title}`}
          aria-busy={leaving || undefined}
          className={buttonClass("primary", "sm", "min-w-28")}
          {...focusProps}
        >
          {leaving ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <Plug className="size-3.5" aria-hidden />}
          {leaving ? "Opening…" : action.label}
        </a>
      );
      break;
    case "add":
      actions = (
        <>
          <Link
            href={action.manageHref}
            onClick={onPageLinkClick}
            aria-label={`Manage ${option.title} accounts`}
            className={buttonClass("ghost", "sm")}
          >
            <Settings2 className="size-3.5" aria-hidden />
            Manage
          </Link>
          <a
            href={action.href}
            onClick={onLeaveClick}
            aria-label={`Add another ${option.name} account`}
            aria-busy={leaving || undefined}
            className={buttonClass("secondary", "sm", "min-w-32")}
            {...focusProps}
          >
            {leaving ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <Plus className="size-3.5" aria-hidden />}
            {leaving ? "Opening…" : action.label}
          </a>
        </>
      );
      break;
  }

  return (
    <li
      aria-labelledby={headingId}
      className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-3 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start"
    >
      <PlatformIcon platform={option.platform} size={36} className="rounded-lg" />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 id={headingId} className="text-sm font-semibold text-ink">
            {option.title}
          </h3>
          <StatusBadge option={option} />
        </div>
        <ul aria-label={`What you can do with ${option.title}`} className="mt-2 flex flex-wrap gap-1">
          {option.features.map((feature) => (
            <li
              key={feature.label}
              className={cn(
                "rounded-full px-2 py-0.5 text-xs",
                feature.paid ? "border border-dashed border-line-strong text-ink-2" : "bg-surface-2 text-ink-2",
              )}
            >
              {feature.label}
              {feature.paid ? <span className="text-ink-3"> · paid</span> : null}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink-2">{option.requirement}</p>
        {option.note ? (
          <p id={noteId} className="mt-1 text-xs text-ink-2">
            {option.note}
          </p>
        ) : null}
      </div>
      <div className="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-3 sm:row-start-1 sm:justify-end">{actions}</div>
    </li>
  );
}
