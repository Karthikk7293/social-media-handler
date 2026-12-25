import type { ReactNode } from "react";
import { Info } from "lucide-react";

/** The one line under a switched-off control saying what's missing (the Google button's pattern). */
export function OffNote({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-3 flex gap-2 text-xs leading-relaxed text-ink-3">
      <Info className="mt-px size-3.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
