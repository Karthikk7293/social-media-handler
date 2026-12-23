"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { disconnectAccountAction, syncAccountAction } from "@/app/actions/accounts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";

/**
 * Sync now / Disconnect for one connected account. Disconnect asks first in a
 * dialog. Buttons are disabled with a visible reason in the demo workspace.
 */
export function AccountActions({
  accountId,
  label,
  platformName,
  syncDisabledReason,
  demo,
}: {
  accountId: string;
  /** "@handle" or the account name, for messages. */
  label: string;
  platformName: string;
  /** Why Sync now can't run for this account (e.g. X reads are off), or null. */
  syncDisabledReason: string | null;
  /** Demo accounts: everything disabled. */
  demo: boolean;
}) {
  const [syncing, startSync] = useTransition();
  const [removing, startRemove] = useTransition();
  const [open, setOpen] = useState(false);

  const sync = () =>
    startSync(async () => {
      const result = await syncAccountAction(accountId);
      if (!result.ok) toast.error(result.error);
      else if (result.demo) toast.info(result.message ?? "Demo workspace: nothing was synced.");
      else toast.success(result.message ?? "Synced.");
    });

  const disconnect = () =>
    startRemove(async () => {
      const result = await disconnectAccountAction(accountId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setOpen(false);
      if (result.demo) toast.info(result.message ?? "Demo workspace: nothing changed.");
      else toast.success(result.message ?? `${platformName} account disconnected.`);
    });

  const syncDisabled = demo || syncing || removing || syncDisabledReason !== null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="secondary"
        size="sm"
        onClick={sync}
        disabled={syncDisabled}
        title={demo ? "Demo account" : (syncDisabledReason ?? undefined)}
        aria-label={`Sync ${platformName} account ${label} now`}
      >
        {syncing ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />}
        {syncing ? "Syncing…" : "Sync now"}
      </Button>

      <Dialog open={open} onOpenChange={(next) => !removing && setOpen(next)}>
        <DialogTrigger asChild>
          <Button
            variant="danger"
            size="sm"
            disabled={demo || removing}
            title={demo ? "Demo account" : undefined}
            aria-label={`Disconnect ${platformName} account ${label}`}
          >
            <Unplug className="size-3.5" aria-hidden />
            Disconnect
          </Button>
        </DialogTrigger>
        <DialogContent
          title={`Disconnect ${label}?`}
          description={`The app forgets this ${platformName} account and its access token. Scheduled posts for it will fail until you connect it again. Nothing is deleted on ${platformName}.`}
        >
          <div className="flex flex-wrap justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary" disabled={removing}>
                Cancel
              </Button>
            </DialogClose>
            <Button variant="danger" onClick={disconnect} disabled={removing}>
              {removing ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Unplug className="size-4" aria-hidden />}
              {removing ? "Disconnecting…" : "Disconnect"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
