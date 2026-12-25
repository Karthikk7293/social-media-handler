"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarX, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { cancelSubscriptionAction } from "@/app/actions/billing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { formatBillingDate } from "@/lib/billing";

/**
 * "Cancel Pro": asks first, then cancels at the end of the period already
 * paid for. Nothing more is charged; Pro stays until then.
 */
export function CancelSubscription({ until, disabledReason }: { until: string | null; disabledReason: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = () =>
    start(async () => {
      setError(null);
      const result = await cancelSubscriptionAction();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      const end = result.data?.until;
      toast.success(end ? `Cancelled. Pro stays on until ${formatBillingDate(end)}.` : "Cancelled. You won't be charged again.");
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-1.5">
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (pending) return;
          setOpen(next);
          if (!next) setError(null);
        }}
      >
        <DialogTrigger asChild>
          <Button
            variant="secondary"
            disabled={disabledReason !== null}
            aria-describedby={disabledReason ? "cancel-disabled-reason" : undefined}
            className="self-start"
          >
            <CalendarX className="size-4" aria-hidden />
            Cancel Pro…
          </Button>
        </DialogTrigger>
        <DialogContent
          title="Cancel Pro?"
          description={
            until
              ? `You won't be charged again. Pro stays on until ${formatBillingDate(until)}, then your workspace moves to Free.`
              : "You won't be charged again, and your workspace moves to Free."
          }
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm text-ink-2">Your accounts, posts and analytics stay as they are. You can upgrade again later.</p>
            {error ? (
              <p role="alert" className="text-sm text-bad">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <DialogClose asChild>
                <Button variant="secondary" disabled={pending}>
                  Keep Pro
                </Button>
              </DialogClose>
              <Button variant="danger" onClick={run} disabled={pending}>
                {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <CalendarX className="size-4" aria-hidden />}
                {pending ? "Cancelling…" : "Cancel Pro"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {disabledReason ? (
        <p id="cancel-disabled-reason" className="text-xs text-ink-2">
          {disabledReason}
        </p>
      ) : null}
    </div>
  );
}
