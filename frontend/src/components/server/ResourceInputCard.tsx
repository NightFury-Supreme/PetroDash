import React from "react";
import { HardDrive, MemoryStick, Cpu, Save, Database, Network, ChevronUp, ChevronDown } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { formatCoins, type BillingRates } from "@/utils/billing";

export type ResourceKey = "diskMb" | "memoryMb" | "cpuPercent" | "backups" | "databases" | "allocations";

export function formatRateHint(key: ResourceKey, rates: BillingRates, perHr: string, locale?: string): string {
  switch (key) {
    case "memoryMb": return `${formatCoins(rates.memoryPerGb, locale)}/GB·${perHr}`;
    case "cpuPercent": return `${formatCoins(rates.cpuPer100Percent, locale)}/100%·${perHr}`;
    case "diskMb": return `${formatCoins(rates.diskPerGb, locale)}/GB·${perHr}`;
    case "backups": return `${formatCoins(rates.backups, locale)}/ea·${perHr}`;
    case "databases": return `${formatCoins(rates.databases, locale)}/ea·${perHr}`;
    case "allocations": return `${formatCoins(rates.allocations, locale)}/ea·${perHr}`;
  }
}

export interface ResourceField {
  key: ResourceKey;
  labelKey: string;
  icon: typeof HardDrive;
  unitKey?: string;
}

export const RESOURCE_FIELDS: ResourceField[] = [
  { key: "diskMb", labelKey: "disk", icon: HardDrive, unitKey: "mb" },
  { key: "memoryMb", labelKey: "memory", icon: MemoryStick, unitKey: "mb" },
  { key: "cpuPercent", labelKey: "cpu", icon: Cpu, unitKey: "percent" },
  { key: "backups", labelKey: "backups", icon: Save },
  { key: "databases", labelKey: "databases", icon: Database },
  { key: "allocations", labelKey: "ports", icon: Network },
];

export const UsageBar = React.memo(function UsageBar({ value, available, exceeds }: { value: number; available: number; exceeds: boolean }) {
  const pct = available > 0 ? Math.min(100, (value / available) * 100) : (value > 0 ? 100 : 0);
  const segments = 40;
  const filled = Math.round((pct / 100) * segments);

  return (
    <div className="flex items-center gap-3 w-full">
      <div className="flex flex-1 gap-[2px]">
        {Array.from({ length: segments }).map((_, i) => (
          <span
            key={i}
            className={`h-3 flex-1 rounded-[2px] ${i < filled ? (exceeds ? "bg-red-500" : "bg-[#FF5722]") : "bg-surface-card"}`}
          />
        ))}
      </div>
      <span className={`text-xs tabular-nums w-8 text-end ${exceeds ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-fg-dim font-medium'}`}>
        {Math.round(pct)}%
      </span>
    </div>
  );
});

export const ResourceInputCard = React.memo(function ResourceInputCard({
  field,
  value,
  remaining,
  violation,
  isExceeding,
  updateValue,
  hourlyMode = false,
  rateHint,
}: {
  field: ResourceField;
  value: number;
  remaining: number;
  violation?: string;
  isExceeding: boolean;
  updateValue: (key: ResourceKey, v: number) => void;
  hourlyMode?: boolean;
  rateHint?: string;
}) {
  const Icon = field.icon;
  const t = useTranslations('Dashboard');
  const format = useFormatter();

  return (
    <div className="relative group">
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-sm font-medium text-fg-secondary">
          <Icon size={14} className="text-fg-dim" />
          {t(field.labelKey)}
        </span>
        {hourlyMode ? (
          rateHint ? <span className="text-[11px] font-mono text-fg-dim">{rateHint}</span> : null
        ) : (
          <span className="text-xs text-fg-dim">
            {t('available')}: <span className="text-fg-secondary font-medium">{format.number(remaining)}</span>
          </span>
        )}
      </div>
      <div className="relative">
        <input
          type="number"
          value={value}
          onChange={(e) => updateValue(field.key, e.target.value === '' ? 0 : Number(e.target.value))}
          className={`h-[42px] w-full rounded-lg border bg-foreground/[0.02] ps-4 pe-16 text-sm text-fg-secondary tabular-nums outline-none transition-colors ${
              violation || isExceeding 
                ? 'border-red-500/50 focus:border-red-500' 
                : 'border-foreground/[0.06] focus:border-[#FF5722]/60'
          }`}
        />
        <div className="absolute end-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {field.unitKey && (
            <span className="pointer-events-none text-xs text-fg-dim font-medium me-0.5">
              {t(field.unitKey)}
            </span>
          )}
          <div className="flex flex-col border-s border-foreground/[0.08] ps-1">
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => updateValue(field.key, (Number(value) || 0) + 1)}
              className="rounded p-0.5 text-fg-dim transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
            >
              <ChevronUp size={11} strokeWidth={2.75} />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => updateValue(field.key, Math.max(0, (Number(value) || 0) - 1))}
              className="rounded p-0.5 text-fg-dim transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
            >
              <ChevronDown size={11} strokeWidth={2.75} />
            </button>
          </div>
        </div>
      </div>
      {(violation || isExceeding) && (
        <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
            {violation || t('exceedsLimit', { num: Math.abs(remaining) })}
        </p>
      )}
      {!hourlyMode && (
        <div className="mt-3 flex items-center justify-between w-full">
          <UsageBar value={Number(value) || 0} available={remaining} exceeds={isExceeding} />
        </div>
      )}
    </div>
  );
});
