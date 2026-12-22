"use client";

import { cn } from "@/lib/utils";

/** Accessible on/off switch (role="switch"). */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
  size = "md",
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Accessible name; not rendered visually. */
  label: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const track = size === "sm" ? "w-8 h-[18px]" : "w-10 h-[22px]";
  const knob = size === "sm" ? "w-3.5 h-3.5" : "w-[18px] h-[18px]";
  const shift = size === "sm" ? "translate-x-[14px]" : "translate-x-[18px]";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-voltage-violet/60",
        "disabled:cursor-not-allowed disabled:opacity-50",
        track,
        checked ? "bg-acid-lime/90 border-acid-lime" : "bg-elevated-surface border-border",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute left-[1px] rounded-full shadow transition-transform duration-200",
          knob,
          checked ? cn(shift, "bg-midnight-ink") : "translate-x-0 bg-secondary-text",
        )}
      />
    </button>
  );
}
