"use client";

import React from "react";
import { useFormatter } from "next-intl";

export function SummaryItem({
  icon,
  label,
  value,
  suffix,
  accent = false,
  loading = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  suffix: string;
  accent?: boolean;
  loading?: boolean;
}) {
  const format = useFormatter();

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:block sm:px-5 sm:py-5 sm:border-e sm:border-foreground/[0.06] sm:last:border-e-0">
      <div className="flex min-w-0 items-center gap-2 text-fg-dim">
        <span className={`shrink-0 ${accent ? "text-[#FF5722]" : "text-fg-faint"}`}>
          {React.cloneElement(icon as React.ReactElement<{ className?: string; size?: number }>, {
            size: 14,
            className: accent ? "text-[#FF5722]" : "text-fg-faint",
          })}
        </span>
        <p className="truncate text-[10px] font-medium uppercase tracking-[0.12em] text-fg-faint">
          {label}
        </p>
      </div>

      <div className="shrink-0 sm:mt-2.5 flex items-baseline gap-1.5">
        {loading ? (
          <div className="h-6 w-14 sm:h-8 sm:w-16 rounded bg-surface-strong animate-pulse" />
        ) : (
          <>
            <span
              className={`text-lg sm:text-2xl font-semibold tracking-tight tabular-nums ${
                accent ? "text-[#FF5722]" : "text-foreground"
              }`}
            >
              {format.number(value)}
            </span>
            <span className="text-[11px] sm:text-xs font-medium text-fg-subtle">{suffix}</span>
          </>
        )}
      </div>
    </div>
  );
}
