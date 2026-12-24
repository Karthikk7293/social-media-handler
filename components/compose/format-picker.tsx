"use client";

import { Info } from "lucide-react";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import { formatRule, formatsFor } from "@/lib/posts/formats";
import type { Platform, PostFormat } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * A segmented control for how a platform's version goes out: Feed / Reel /
 * Story on Instagram, Post / Story on Facebook, Video / Short on YouTube.
 * Native radio buttons, so arrow keys and screen readers work as usual.
 * Renders nothing for platforms with a single format (X).
 */
export function FormatPicker({
  platform,
  value,
  onChange,
}: {
  platform: Platform;
  value: PostFormat;
  onChange: (format: PostFormat) => void;
}) {
  const options = formatsFor(platform);
  if (options.length < 2) return null;
  const name = `format-${platform}`;
  const current = formatRule(platform, value);

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={`${name}-hint`}>
      <legend className="mb-1.5 text-sm font-medium text-ink">Post as</legend>
      <div className="inline-flex w-full max-w-md rounded-lg border border-line bg-surface-2 p-0.5 sm:w-auto">
        {options.map((option) => (
          <label
            key={option.format}
            className={cn(
              "relative flex min-h-9 flex-1 cursor-pointer items-center justify-center rounded-md px-3 text-sm text-ink-2 transition-colors select-none sm:flex-none",
              "hover:text-ink has-[input:checked]:bg-surface has-[input:checked]:font-semibold has-[input:checked]:text-ink has-[input:checked]:shadow-sm",
              "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-1 has-[input:focus-visible]:outline-accent",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.format}
              checked={current.format === option.format}
              onChange={() => onChange(option.format)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      <p className="flex items-start gap-1.5 text-xs leading-relaxed text-ink-2" id={`${name}-hint`}>
        <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        <span>
          <span className="sr-only">{PLATFORM_INFO[platform].name} {current.label}: </span>
          {current.hint}
        </span>
      </p>
    </fieldset>
  );
}
