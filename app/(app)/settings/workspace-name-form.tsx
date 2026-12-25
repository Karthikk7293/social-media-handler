"use client";

import { useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import { renameWorkspaceAction, type WorkspaceFormState } from "@/app/actions/workspace";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";

/** Renames the workspace. The name is only shown to you. */
export function WorkspaceNameForm({ name, maxLength }: { name: string; maxLength: number }) {
  const [state, action, pending] = useActionState(renameWorkspaceAction, null as WorkspaceFormState);

  return (
    <form action={action} className="flex flex-col gap-1.5">
      <Label htmlFor="workspace-name">Workspace name</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="workspace-name"
          name="name"
          defaultValue={name}
          required
          maxLength={maxLength}
          autoComplete="off"
          aria-invalid={state && !state.ok ? true : undefined}
          aria-describedby="workspace-name-status"
          className="max-w-sm min-w-0 flex-1"
        />
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
      <p id="workspace-name-status" role="status" className={state && !state.ok ? "text-xs text-bad" : "text-xs text-ink-2"}>
        {state ? (state.ok ? state.message : state.error) : null}
      </p>
    </form>
  );
}
