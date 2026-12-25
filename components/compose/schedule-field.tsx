"use client";

import { X } from "lucide-react";
import { DemoBadge } from "@/components/ui/demo-badge";
import { Input, Label } from "@/components/ui/field";
import { toLocalInputValue } from "@/lib/posts/calendar";

/** The daily cron (vercel.json) runs at 02:30 UTC. */
function dailyRunLocalTime(): string {
  const d = new Date();
  d.setUTCHours(2, 30, 0, 0);
  return d.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
}

/**
 * When to publish, in the viewer's local time (datetime-local). Converted
 * to UTC ISO by the composer. Without QStash keys, scheduled posts go out
 * with the once-a-day run instead of at the exact minute.
 */
export function ScheduleField({
  value,
  onChange,
  scheduler,
  canSetup,
  error,
  now,
}: {
  value: string;
  onChange: (value: string) => void;
  scheduler: boolean;
  /** The viewer can open Setup (admins); members get an explanation without key names or a link. */
  canSetup: boolean;
  error: string | null;
  now: number;
}) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const min = now > 0 ? toLocalInputValue(new Date(now + 60_000)) : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="schedule-at">Publish at</Label>
        {!scheduler ? (
          <DemoBadge
            href={canSetup ? "/setup#scheduler" : null}
            reason={
              canSetup
                ? `Exact-minute publishing needs the Upstash QStash keys (QSTASH_TOKEN, QSTASH_CURRENT_SIGNING_KEY, QSTASH_NEXT_SIGNING_KEY). Until then scheduled posts are saved and go out with the daily run, once a day at about ${dailyRunLocalTime()} your time.`
                : `Scheduled posts are saved and go out with the daily run, once a day at about ${dailyRunLocalTime()} your time. Exact-minute publishing isn't turned on for this app yet.`
            }
          />
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <Input
          id="schedule-at"
          type="datetime-local"
          value={value}
          min={min}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby="schedule-hint"
          className="max-w-64"
        />
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="rounded-md p-2 text-ink-3 hover:bg-surface-2 hover:text-ink"
            aria-label="Clear the publish time"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>
      <p id="schedule-hint" className="text-xs text-ink-2">
        Your time zone: {timeZone}.{" "}
        {scheduler ? "Goes out at this exact minute." : `Without QStash it goes out with the daily run after this time (about ${dailyRunLocalTime()}).`}
      </p>
      {error ? (
        <p className="text-xs text-bad" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
