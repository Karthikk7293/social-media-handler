"use client";

import { useTransition } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { syncAccountAction } from "@/app/actions/accounts";
import { Button } from "@/components/ui/button";

/** Syncs every live account one after another (platform rate limits prefer that to a burst). */
export function SyncAllButton({ accountIds, disabledReason }: { accountIds: string[]; disabledReason: string | null }) {
  const [pending, start] = useTransition();

  const run = () =>
    start(async () => {
      const toastId = toast.loading(`Syncing ${accountIds.length} ${accountIds.length === 1 ? "account" : "accounts"}…`);
      let synced = 0;
      const failures: string[] = [];
      for (const [i, id] of accountIds.entries()) {
        toast.loading(`Syncing account ${i + 1} of ${accountIds.length}…`, { id: toastId });
        const result = await syncAccountAction(id);
        if (result.ok) synced++;
        else failures.push(result.error);
      }
      if (failures.length === 0) {
        toast.success(`All ${synced} ${synced === 1 ? "account is" : "accounts are"} synced.`, { id: toastId });
      } else {
        toast.error(`${synced} synced, ${failures.length} failed. ${failures[0]}`, { id: toastId });
      }
    });

  const disabled = pending || accountIds.length === 0 || disabledReason !== null;
  return (
    <Button variant="secondary" onClick={run} disabled={disabled} title={disabledReason ?? undefined}>
      {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />}
      {pending ? "Syncing…" : "Sync all"}
    </Button>
  );
}
