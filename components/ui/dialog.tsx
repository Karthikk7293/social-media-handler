"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

const SIZES = {
  md: "sm:max-w-lg",
  lg: "sm:max-w-xl",
} as const;

type ContentProps = Omit<ComponentProps<typeof DialogPrimitive.Content>, "title" | "children" | "className"> & {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Classes for the scrolling body under the title. */
  bodyClassName?: string;
  size?: keyof typeof SIZES;
  /**
   * Below `sm`, dock to the bottom edge as a sheet (slides up, full width,
   * safe-area aware). From `sm` up it's the usual centred dialog.
   */
  sheet?: boolean;
};

/**
 * A modal dialog on Radix: focus is trapped inside, Esc and a click outside
 * close it, page scroll is locked, and focus goes back to the trigger. The
 * title row stays put while a long body scrolls. Opening and closing animate
 * (app/(app)/app.css), except under reduced motion.
 */
export function DialogContent({
  title,
  description,
  children,
  className,
  bodyClassName,
  size = "md",
  sheet = false,
  ...contentProps
}: ContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="dialog-overlay fixed inset-0 z-40 bg-black/40" />
      <DialogPrimitive.Content
        {...contentProps}
        className={cn(
          "dialog-content fixed z-50 flex flex-col border border-line bg-surface shadow-xl outline-none",
          sheet
            ? [
                "dialog-sheet inset-x-0 bottom-0 max-h-[92dvh] rounded-t-2xl border-b-0",
                "sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[85dvh] sm:w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border-b",
              ]
            : "top-1/2 left-1/2 max-h-[85dvh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl",
          SIZES[size],
          className,
        )}
      >
        {sheet ? <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden" /> : null}
        <div className="flex shrink-0 items-start justify-between gap-4 px-5 pt-5">
          <div className="min-w-0">
            <DialogPrimitive.Title className="text-base font-semibold text-ink">{title}</DialogPrimitive.Title>
            {description ? (
              <DialogPrimitive.Description className="mt-1 text-sm text-ink-2">{description}</DialogPrimitive.Description>
            ) : (
              <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close className="-mt-1 -mr-1 shrink-0 rounded-md p-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink" aria-label="Close">
            <X className="size-4" aria-hidden />
          </DialogPrimitive.Close>
        </div>
        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-5",
            sheet && "pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5",
            bodyClassName,
          )}
        >
          {children}
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
