"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Card className="mx-auto mt-10 max-w-lg p-8 text-center">
      <TriangleAlert className="mx-auto size-8 text-bad" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold">This page didn&apos;t load</h1>
      <p className="mt-1 text-sm text-ink-2">
        Something went wrong on our side. Try again; if it keeps happening, an admin can check the Setup page for a service
        that isn&apos;t responding.
      </p>
      {error.digest ? <p className="mt-2 font-mono text-xs text-ink-3">Reference: {error.digest}</p> : null}
      <div className="mt-6 flex justify-center gap-2">
        <Button onClick={reset}>Try again</Button>
        {/* Not a Setup link: only admins can open Setup, and everyone else would land on a 404. */}
        <ButtonLink href="/dashboard" variant="secondary">
          Go to the dashboard
        </ButtonLink>
      </div>
    </Card>
  );
}
