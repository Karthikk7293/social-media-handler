"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, LogOut, Menu, X } from "lucide-react";
import { AddAccountButton } from "@/components/accounts/add-account-dialog";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { NAV_SECTIONS, isActive } from "./nav";

interface SidebarProps {
  live: boolean;
  userEmail: string | null;
  signOut: (() => Promise<void>) | null;
}

/**
 * A small spinner at the end of the clicked item while its page is on the
 * way. Fixed size and always rendered, so the label never shifts; it only
 * fades in if the navigation takes more than a beat (app/(app)/app.css).
 * Usually invisible: every app page has a prefetched loading skeleton.
 */
function PendingHint() {
  const { pending } = useLinkStatus();
  return (
    <span aria-hidden data-pending={pending} className="nav-pending ml-auto inline-flex size-4 shrink-0 items-center justify-center">
      <LoaderCircle className={cn("size-3.5", pending && "animate-spin")} />
    </span>
  );
}

function NavList({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {NAV_SECTIONS.map((section, i) => (
        <div key={section.title ?? i}>
          {section.title ? (
            <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{section.title}</p>
          ) : null}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active = isActive(pathname, item);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                      active ? "bg-accent-soft font-medium text-accent-text" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    {item.label}
                    <PendingHint />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Footer({ live, userEmail, signOut }: SidebarProps) {
  return (
    <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex items-center gap-2 px-3 text-xs text-ink-2">
        <span aria-hidden className={cn("size-2 rounded-full", live ? "bg-good" : "bg-warn")} />
        {live ? "Live workspace" : "Demo workspace"}
      </div>
      {userEmail && signOut ? (
        <form action={signOut} className="flex items-center justify-between gap-2 px-3">
          <span className="truncate text-xs text-ink-2" title={userEmail}>
            {userEmail}
          </span>
          <button type="submit" className="rounded-md p-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink" aria-label="Sign out" title="Sign out">
            <LogOut className="size-4" />
          </button>
        </form>
      ) : null}
    </div>
  );
}

/** The `lg` breakpoint, where the desktop sidebar takes over from the menu. */
const DESKTOP = "(min-width: 64rem)";

export function Sidebar(props: SidebarProps) {
  const pathname = usePathname();
  // The menu is open on the page it was opened on, so any navigation closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn !== null && openOn === pathname;
  const close = () => setOpenOn(null);

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  /** The menu closed to open the Add account pop-up: that pop-up owns focus now. */
  const handOffFocusRef = useRef(false);

  // Widening the window past `lg` hides the menu; close it so the page isn't left scroll-locked.
  useEffect(() => {
    if (!open) return;
    const query = window.matchMedia(DESKTOP);
    const onChange = () => {
      if (query.matches) setOpenOn(null);
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [open]);

  return (
    <>
      {/* Desktop */}
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-5 overflow-y-auto overscroll-contain border-r border-line bg-surface px-3 py-5 lg:flex">
        <Link href="/dashboard" className="px-3">
          <Logo />
        </Link>
        <AddAccountButton className="w-full" />
        <NavList pathname={pathname} />
        <Footer {...props} />
      </aside>

      {/* Mobile: top bar, and the menu as a modal drawer (focus trap, Esc, scroll lock from Radix). */}
      <DialogPrimitive.Root open={open} onOpenChange={(next) => setOpenOn(next ? pathname : null)}>
        <div className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:hidden">
          <Link href="/dashboard">
            <Logo />
          </Link>
          <DialogPrimitive.Trigger asChild>
            <button ref={menuButtonRef} type="button" className="rounded-lg p-2 text-ink-2 hover:bg-surface-2" aria-label="Open menu">
              <Menu className="size-5" aria-hidden />
            </button>
          </DialogPrimitive.Trigger>
        </div>

        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="dialog-overlay fixed inset-0 z-40 bg-black/40 lg:hidden" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              if (!handOffFocusRef.current) return;
              handOffFocusRef.current = false;
              event.preventDefault();
            }}
            className="drawer-panel fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col gap-5 overflow-y-auto overscroll-contain bg-surface px-3 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl outline-none lg:hidden"
          >
            <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
            <div className="flex items-center justify-between px-3">
              <Logo />
              <DialogPrimitive.Close className="rounded-lg p-2 text-ink-2 hover:bg-surface-2" aria-label="Close menu">
                <X className="size-5" aria-hidden />
              </DialogPrimitive.Close>
            </div>
            <AddAccountButton
              className="w-full"
              returnFocusTo={menuButtonRef}
              onBeforeOpen={() => {
                handOffFocusRef.current = true;
                close();
              }}
            />
            <NavList pathname={pathname} onNavigate={close} />
            <Footer {...props} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
