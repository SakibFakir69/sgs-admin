/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";

import { cn, initials } from "@/lib/utils";

/**
 * Game artwork with a branded placeholder when the image is missing or fails
 * to load. The parent controls size via className.
 */
export function GameImage({
  src,
  name,
  className,
  rounded = "rounded",
  textClass = "text-title-lg",
}: {
  src: string | null | undefined;
  name: string;
  className?: string;
  rounded?: string;
  textClass?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = Boolean(src) && failed !== src;
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-midnight-ink border border-border flex items-center justify-center shrink-0",
        rounded,
        className,
      )}
    >
      {showImage ? (
        <img
          src={src as string}
          alt={name}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover"
          onError={() => setFailed(src ?? null)}
        />
      ) : (
        <div
          aria-label={name}
          role="img"
          className="absolute inset-0 flex items-center justify-center bg-linear-to-br from-voltage-violet/35 via-midnight-ink to-acid-lime/15"
        >
          <span className={cn("font-display text-primary-text/90 tracking-wide select-none", textClass)}>
            {initials(name) || "?"}
          </span>
        </div>
      )}
    </div>
  );
}
