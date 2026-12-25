"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { CircleCheck, X } from "lucide-react";

/**
 * Shown on the home page after someone deletes their account (/?deleted=1).
 * Reads the query in the browser so the landing page itself stays static.
 */
export function DeletedNotice() {
  const params = useSearchParams();
  const router = useRouter();
  if (params.get("deleted") !== "1") return null;

  return (
    <div className="mx-auto max-w-6xl px-5 pt-4">
      <div role="status" className="flex items-start gap-3 rounded-xl border border-good/30 bg-good-soft px-4 py-3 text-sm text-ink">
        <CircleCheck className="mt-0.5 size-4 shrink-0 text-good" aria-hidden />
        <p className="flex-1">
          <strong className="font-semibold">Your account and data were deleted.</strong> You&apos;ve been signed out. Posts already
          published stay on the platforms.
        </p>
        <button
          type="button"
          onClick={() => router.replace("/", { scroll: false })}
          className="-m-1 rounded-md p-1 text-ink-3 hover:bg-surface hover:text-ink"
          aria-label="Dismiss"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
