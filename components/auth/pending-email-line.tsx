"use client";

import { usePendingEmail } from "./pending-email";

/** "We sent it to name@example.com.", from the address remembered in this tab; nothing when there's none. */
export function PendingEmailLine() {
  const email = usePendingEmail();
  if (!email) return null;
  return (
    <p className="mt-3 text-ink-2">
      Address: <span className="font-medium break-all text-ink">{email}</span>
    </p>
  );
}
