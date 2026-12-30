import React from "react";
import type { CredentialRowProps } from "./types";

export function CredentialRow({
  icon,
  label,
  description,
  value,
  action,
  mono = false,
}: CredentialRowProps) {
  return (
    <div className="flex flex-col gap-2.5 md:grid md:grid-cols-[minmax(240px,1fr)_minmax(0,1fr)_180px] items-start md:items-center md:gap-4 px-4 sm:px-5 py-4 transition hover:bg-foreground/[0.02]">
      <div className="flex items-start md:items-center gap-3 w-full min-w-0">
        <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center text-fg-secondary">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-fg-secondary">{label}</p>
          <p className="mt-0.5 text-xs sm:text-[13px] text-fg-dim">{description}</p>
        </div>
      </div>

      <div className="flex items-center w-full min-w-0 ps-11 md:ps-0">
        <p
          className={`min-w-0 break-all md:break-normal md:truncate text-sm tabular-nums ${
            mono ? "font-mono text-[13px] text-fg-dim" : "text-fg-secondary"
          }`}
        >
          {value}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 w-full ps-11 md:ps-0">{action}</div>
    </div>
  );
}
