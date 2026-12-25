import type { ReactNode } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/** A message for a whole form: an alert for problems, a polite status line for good news. */
export function FormMessage({ tone, children, className }: { tone: "error" | "success"; children: ReactNode; className?: string }) {
  if (tone === "error") {
    return (
      <p role="alert" className={cn("flex gap-2 rounded-lg border border-bad/20 bg-bad-soft p-3 text-sm text-bad", className)}>
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{children}</span>
      </p>
    );
  }
  return (
    <p role="status" className={cn("flex gap-2 rounded-lg border border-good/20 bg-good-soft p-3 text-sm text-good", className)}>
      <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
