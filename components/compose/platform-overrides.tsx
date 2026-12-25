"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { useState } from "react";
import { Field, Input, Textarea } from "@/components/ui/field";
import { PlatformIcon } from "@/components/ui/platform-icon";
import { Select, type SelectOption } from "@/components/ui/select";
import { PLATFORM_INFO } from "@/lib/platforms/meta";
import { formatOf, formatRule } from "@/lib/posts/formats";
import { hasOwnText, issuesFor, textStatus, titleStatus, type ValidationIssue } from "@/lib/posts/validate";
import type { Platform, PlatformContent, Post } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CharCounter } from "./char-counter";
import { FormatPicker } from "./format-picker";

type Privacy = NonNullable<PlatformContent["privacy"]>;

const PRIVACY_OPTIONS: readonly (SelectOption & { value: Privacy })[] = [
  { value: "public", label: "Public" },
  { value: "unlisted", label: "Unlisted" },
  { value: "private", label: "Private" },
];

/**
 * Per-platform tweaks: the format (feed post, Reel, Story, Short), custom
 * text for any platform, plus YouTube's title and privacy. Every account of
 * a platform gets that platform's version.
 */
export function PlatformOverrides({
  platforms,
  text,
  overrides,
  onChange,
  issues,
}: {
  platforms: Platform[];
  text: string;
  overrides: Post["overrides"];
  onChange: (platform: Platform, patch: PlatformContent) => void;
  issues: ValidationIssue[];
}) {
  const [picked, setPicked] = useState<Platform | null>(null);
  if (platforms.length === 0) return null;
  // YouTube needs a title, so open its tab first when it's selected and the title is empty.
  const fallback = platforms.includes("youtube") && !overrides.youtube?.title?.trim() ? "youtube" : platforms[0];
  const active = picked && platforms.includes(picked) ? picked : fallback;
  const draft = { text, overrides };

  return (
    <Tabs.Root value={active} onValueChange={(v) => setPicked(v as Platform)} className="flex flex-col gap-3">
      <Tabs.List aria-label="Customize per platform" className="flex gap-1 overflow-x-auto border-b border-line">
        {platforms.map((p) => {
          const problems = issuesFor(issues, p).length;
          const format = formatRule(p, formatOf(overrides, p));
          return (
            <Tabs.Trigger
              key={p}
              value={p}
              className={cn(
                "-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm whitespace-nowrap text-ink-2 hover:text-ink",
                "data-[state=active]:border-accent data-[state=active]:font-medium data-[state=active]:text-ink",
                "border-transparent",
              )}
            >
              <PlatformIcon platform={p} size={16} />
              {PLATFORM_INFO[p].name}
              {format.format !== "post" ? <span className="rounded-full bg-surface-2 px-1.5 text-[11px] font-medium text-ink-2">{format.label}</span> : null}
              {format.showsText && hasOwnText(draft, p) ? <span className="text-xs text-ink-2">(custom)</span> : null}
              {problems > 0 ? (
                <span className="rounded-full bg-bad-soft px-1.5 text-[11px] font-semibold text-bad">
                  {problems}
                  <span className="sr-only"> {problems === 1 ? "problem" : "problems"}</span>
                </span>
              ) : null}
            </Tabs.Trigger>
          );
        })}
      </Tabs.List>

      {platforms.map((p) => {
        const info = PLATFORM_INFO[p];
        const own = overrides[p] ?? {};
        const status = textStatus(draft, p);
        const title = titleStatus(draft, p);
        const titleIssue = issuesFor(issues, p, "title")[0];
        const format = formatRule(p, formatOf(overrides, p));
        return (
          <Tabs.Content key={p} value={p} className="flex flex-col gap-4 focus-visible:outline-none">
            <FormatPicker platform={p} value={format.format} onChange={(next) => onChange(p, { format: next })} />
            {title ? (
              <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                <Field
                  label={`${info.name} title`}
                  htmlFor={`title-${p}`}
                  error={titleIssue?.message}
                  hint={<CharCounter status={title} />}
                >
                  <Input
                    id={`title-${p}`}
                    value={own.title ?? ""}
                    onChange={(e) => onChange(p, { title: e.target.value })}
                    placeholder="A clear, searchable title"
                    aria-invalid={titleIssue ? true : undefined}
                  />
                </Field>
                <Field label="Privacy" htmlFor={`privacy-${p}`}>
                  <Select
                    id={`privacy-${p}`}
                    value={own.privacy ?? "public"}
                    onValueChange={(next) => onChange(p, { privacy: next as Privacy })}
                    options={PRIVACY_OPTIONS}
                    className="sm:w-40"
                  />
                </Field>
              </div>
            ) : null}
            {format.showsText ? (
              <Field
                label={`${info.name} ${p === "youtube" ? "description" : "text"} (optional)`}
                htmlFor={`text-${p}`}
                hint={
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <CharCounter status={status} />
                    <span>{hasOwnText(draft, p) ? `Only ${info.name} gets this text.` : "Empty: uses the shared text."}</span>
                  </span>
                }
              >
                <Textarea
                  id={`text-${p}`}
                  value={own.text ?? ""}
                  onChange={(e) => onChange(p, { text: e.target.value })}
                  placeholder={text.trim() ? text : `Text just for ${info.name}`}
                  rows={4}
                />
              </Field>
            ) : (
              <p className="rounded-lg border border-dashed border-line px-3 py-2.5 text-sm text-ink-2">
                {info.name} Stories have no caption, so there&apos;s no {info.name} text to write here.
              </p>
            )}
          </Tabs.Content>
        );
      })}
    </Tabs.Root>
  );
}
