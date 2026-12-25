"use client";

import { useActionState, useState } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { deleteMyWorkspaceAction, type WorkspaceFormState } from "@/app/actions/workspace";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/field";

/**
 * "Delete my account and data": a dialog where the person types their own
 * email address before the button works. The server checks it again. On
 * success the action signs out and goes to the home page.
 */
export function DeleteAccount({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [state, action, pending] = useActionState(deleteMyWorkspaceAction, null as WorkspaceFormState);
  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) setTyped("");
      }}
    >
      <DialogTrigger asChild>
        <Button variant="danger">
          <Trash2 className="size-4" aria-hidden />
          Delete my account and data…
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Delete your account and data?"
        description="This can't be undone. Everything in your workspace is deleted straight away, and you're signed out."
      >
        <form action={action} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="confirm-email">
              Type <span className="font-mono break-all">{email}</span> to confirm
            </Label>
            <Input
              id="confirm-email"
              name="confirmEmail"
              type="email"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              required
            />
            {state && !state.ok ? (
              <p role="alert" className="text-xs text-bad">
                {state.error}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="danger" disabled={!matches || pending}>
              {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
              {pending ? "Deleting…" : "Delete everything"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
