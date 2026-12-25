"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { Fragment, useState } from "react";
import { cn } from "@/lib/utils";
import { controlClass } from "./field";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/** A titled run of options, such as "Suggested" above "All countries". */
export interface SelectOptionGroup {
  label: string;
  options: readonly SelectOption[];
}

type Entry = SelectOption | SelectOptionGroup;

function isGroup(entry: Entry): entry is SelectOptionGroup {
  return "options" in entry;
}

function labelOf(entries: readonly Entry[], value: string): string | null {
  for (const entry of entries) {
    const found = isGroup(entry) ? entry.options.find((o) => o.value === value) : entry.value === value ? entry : null;
    if (found) return found.label;
  }
  return null;
}

// The row with keyboard focus or under the pointer is `data-highlighted`. It is
// also the focused element, and the tint is its focus mark: the global
// :focus-visible outline is turned off (it would trail the pointer too).
const ITEM =
  "relative flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-ink outline-none! select-none " +
  "data-[highlighted]:bg-surface-2 data-[state=checked]:bg-accent-soft data-[state=checked]:text-accent-text " +
  "data-[state=checked]:data-[highlighted]:bg-accent-soft data-[disabled]:pointer-events-none data-[disabled]:opacity-50";

const SCROLL_BUTTON = "flex h-6 shrink-0 cursor-default items-center justify-center bg-surface text-ink-2";

/**
 * One row. Radix builds its hidden <select> and its copy of the picked label
 * from each row's <ItemText>, one per value. So when a value shows twice
 * ("Suggested" above the full list), only its first row carries <ItemText>;
 * a `repeat` row is plain text and still picks, checks and type-ahead matches.
 */
function Item({ option, muted, repeat }: { option: SelectOption; muted?: boolean; repeat?: boolean }) {
  return (
    <SelectPrimitive.Item
      value={option.value}
      textValue={option.label}
      disabled={option.disabled}
      className={cn(ITEM, muted && "text-ink-2")}
    >
      <span className="min-w-0 truncate">{repeat ? option.label : <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>}</span>
      <SelectPrimitive.ItemIndicator className="ml-auto shrink-0">
        <Check aria-hidden strokeWidth={2.5} className="size-4" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

/**
 * The app's dropdown, on Radix Select: a button styled like <Input> that
 * opens a list in the app's own colors. Arrow keys, Home/End and typing a
 * name move through the list, Enter picks, Esc closes.
 *
 * In a <form> it submits like a native <select> under `name` (Radix keeps a
 * hidden one in step, so browser autofill and a form reset still work). Use
 * `defaultValue` there, or `value` + `onValueChange` to control it.
 * `onValueChange` fires either way. A value that an option repeats (a
 * "Suggested" group above the full list) is fine.
 */
export function Select({
  id,
  name,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  emptyLabel,
  disabled,
  required,
  autoComplete,
  className,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: {
  id: string;
  name?: string;
  /** Options, groups of options, or a mix. */
  options: readonly Entry[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Shown on the button while nothing is picked. */
  placeholder?: string;
  /** Adds a first row with this label that clears the choice (the value becomes ""). For optional fields. */
  emptyLabel?: string;
  disabled?: boolean;
  required?: boolean;
  autoComplete?: string;
  /** Classes for the button, e.g. a height or width. */
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  // What the button shows. Radix can copy the picked row's text into the
  // button by itself, but only once the page has loaded in the browser;
  // tracking the value here puts the label in the server-rendered HTML too.
  const [picked, setPicked] = useState(defaultValue ?? "");
  const current = value ?? picked;

  const seen = new Set<string>(emptyLabel ? [""] : []);
  const row = (option: SelectOption) => {
    const repeat = seen.has(option.value);
    seen.add(option.value);
    return <Item key={option.value} option={option} repeat={repeat} />;
  };

  return (
    <SelectPrimitive.Root
      name={name}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        setPicked(next);
        onValueChange?.(next);
      }}
      disabled={disabled}
      required={required}
      autoComplete={autoComplete}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        className={cn(
          controlClass,
          "group flex h-10 items-center justify-between gap-2 text-left data-[placeholder]:text-ink-2",
          "data-[state=open]:border-accent data-[state=open]:ring-2 data-[state=open]:ring-accent/20",
          className,
        )}
      >
        <span className="min-w-0 truncate">
          <SelectPrimitive.Value placeholder={placeholder}>{labelOf(options, current) ?? current}</SelectPrimitive.Value>
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-2 transition-transform group-data-[state=open]:rotate-180" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className={cn(
            "select-content z-50 overflow-hidden rounded-lg border border-line bg-surface shadow-lg",
            "max-h-[min(20rem,var(--radix-select-content-available-height))] max-w-[calc(100vw-1rem)] min-w-(--radix-select-trigger-width)",
          )}
        >
          <SelectPrimitive.ScrollUpButton className={cn(SCROLL_BUTTON, "border-b border-line")}>
            <ChevronUp aria-hidden className="size-4" />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport className="flex flex-col gap-0.5 p-1">
            {emptyLabel ? <Item option={{ value: "", label: emptyLabel }} muted /> : null}
            {options.map((entry, i) =>
              isGroup(entry) ? (
                <Fragment key={`group-${entry.label}`}>
                  {i > 0 || emptyLabel ? <SelectPrimitive.Separator className="mx-1.5 my-1 h-px shrink-0 bg-line" /> : null}
                  <SelectPrimitive.Group className="flex flex-col gap-0.5">
                    <SelectPrimitive.Label className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-ink-2">{entry.label}</SelectPrimitive.Label>
                    {entry.options.map(row)}
                  </SelectPrimitive.Group>
                </Fragment>
              ) : (
                row(entry)
              ),
            )}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className={cn(SCROLL_BUTTON, "border-t border-line")}>
            <ChevronDown aria-hidden className="size-4" />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
