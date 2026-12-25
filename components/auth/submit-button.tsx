"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The submit button of an auth form: a spinner and "pending" text while the action runs. */
export function SubmitButton({
  children,
  pendingLabel,
  disabled,
  variant = "primary",
  className,
  describedBy,
}: {
  children: ReactNode;
  pendingLabel: string;
  disabled?: boolean;
  variant?: "primary" | "secondary";
  className?: string;
  describedBy?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      aria-disabled={disabled || pending}
      aria-describedby={describedBy}
      className={buttonClass(variant, "md", cn("h-11 w-full text-[15px]", className))}
    >
      {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
      {pending ? pendingLabel : children}
    </button>
  );
}
