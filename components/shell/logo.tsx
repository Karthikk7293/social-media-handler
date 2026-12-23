import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect width="32" height="32" rx="8" fill="#2370cd" />
      <path d="M9 20.5c0-2.5 2-4.5 4.5-4.5h5c2.5 0 4.5-2 4.5-4.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="9" cy="11" r="2.6" fill="#fff" />
      <circle cx="23" cy="21" r="2.6" fill="#fff" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-[15px] leading-tight font-semibold tracking-tight text-ink">
        Social Media
        <br />
        Handler
      </span>
    </span>
  );
}
