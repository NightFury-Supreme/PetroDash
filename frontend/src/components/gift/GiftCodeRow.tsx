"use client";

import { Copy } from "lucide-react";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { RowActionButton } from "@/components/ui/RowActionButton";

type TabStatus = "Active" | "Inactive";

interface GiftCodeRowProps {
  code: string;
  description?: string;
  reward: string;
  expires: string;
  uses: string;
  status: TabStatus;
  statusLabel: string;
  copyLabel: string;
  copyCodeLabel: string;
  mobileRewardLabel: string;
  mobileExpiresLabel: string;
  mobileUsesLabel: string;
  onCopy: () => void;
}

export function GiftCodeRow({
  code,
  description,
  reward,
  expires,
  uses,
  status,
  statusLabel,
  copyLabel,
  copyCodeLabel,
  mobileRewardLabel,
  mobileExpiresLabel,
  mobileUsesLabel,
  onCopy,
}: GiftCodeRowProps) {
  const active = status === "Active";

  return (
    <div className="transition hover:bg-foreground/[0.015]">
      <div className="hidden gap-4 grid-cols-[1.8fr_1fr_1fr_70px_90px_80px] items-center px-5 py-5 lg:grid">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-foreground/70">{code}</p>
          {description && (
            <p className="mt-0.5 truncate text-xs text-foreground/35">{description}</p>
          )}
        </div>
        <span className="truncate text-xs font-medium text-foreground/70">{reward}</span>
        <span className="text-xs text-foreground/35">{expires}</span>
        <span className="text-xs text-foreground/35">{uses}</span>

        <StatusIndicator status={active ? "active" : "inactive"} label={statusLabel} />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onCopy}
            aria-label={copyLabel}
            className="inline-flex items-center gap-1.5 text-xs text-foreground/30 transition-colors hover:text-foreground"
          >
            <Copy className="h-3 w-3" />
            {copyLabel}
          </button>
        </div>
      </div>
      <div className="px-4 py-4 sm:px-5 lg:hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-mono text-sm font-medium text-foreground">{code}</p>
            {description && (
              <p className="mt-0.5 line-clamp-2 text-xs text-fg-dim">{description}</p>
            )}
          </div>
          <div className="shrink-0 pt-0.5">
            <StatusIndicator status={active ? "active" : "inactive"} label={statusLabel} />
          </div>
        </div>

        <div className="mt-3 min-w-0">
          <p className="text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint">{mobileRewardLabel}</p>
          <p className="mt-0.5 break-words text-xs font-medium text-fg-secondary tabular-nums">{reward}</p>
        </div>

        <div className="mt-3 flex items-end justify-between gap-3">
          <div className="flex min-w-0 items-start gap-6">
            <div className="min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint">{mobileExpiresLabel}</p>
              <p className="mt-0.5 whitespace-nowrap text-xs text-fg-secondary tabular-nums">{expires}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint">{mobileUsesLabel}</p>
              <p className="mt-0.5 whitespace-nowrap text-xs text-fg-secondary tabular-nums">{uses}</p>
            </div>
          </div>

          <RowActionButton onClick={onCopy} title={copyCodeLabel} aria-label={copyCodeLabel}>
            <Copy size={14} />
          </RowActionButton>
        </div>
      </div>
    </div>
  );
}
