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
    <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(250px,1fr)_1fr_120px] items-start md:items-center px-5 py-4 transition hover:bg-foreground/[0.02]">
      <div className="flex items-center gap-3 w-full">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-foreground/[0.04] text-foreground/50">
          {icon}
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">{label}</p>
          <p className="mt-0.5 text-[11px] text-foreground/40">{description}</p>
        </div>
      </div>

      <div className="flex items-center w-full min-w-0 md:mt-0 bg-surface-2 p-2 md:p-0 md:bg-transparent rounded-md border border-foreground/5 md:border-transparent">
        <p
          className={`truncate text-sm text-foreground/70 ${
            mono ? "font-mono text-[13px] text-foreground/50" : ""
          }`}
        >
          {value}
        </p>
      </div>

      <div className="flex items-center justify-start md:justify-end w-full">{action}</div>
    </div>
  );
}
