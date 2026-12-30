import React from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { DistributionItem, PlanRevenueItem } from "@/hooks/admin/dashboard";

export const COLORS = {
  primary: "#ff5a1f", blue: "#4d91ff", green: "#16c784", yellow: "#e0a900",
  red: "#ef514b", purple: "#a875ff", cyan: "#37c6d0", muted: "#666666",
};

export interface ChartTooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

export interface ChartTooltipProps {
  active?: boolean;
  payload?: ChartTooltipPayloadItem[];
  label?: string;
  currency?: string;
}

export function ChartTooltip({ active, payload, label, currency }: ChartTooltipProps) {
  const format = useFormatter();
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line-card bg-surface-3 p-3 shadow-xl flex flex-col gap-1.5 text-xs">
      <div className="text-fg-dim font-medium mb-1">{label}</div>
      {payload.map((item) => {
        let displayVal = typeof item.value === "number" ? format.number(item.value) : String(item.value ?? '');
        const key = String(item.dataKey || '').toLowerCase();
        const name = String(item.name || '').toLowerCase();
        if ((key === "revenue" || key === "refunds" || name === "revenue" || name === "refunds") && currency) {
          displayVal = `${displayVal} ${currency}`;
        } else if (key === "response" || key === "resolution" || name.includes("response") || name.includes("resolution")) {
          const val = Number(item.value);
          if (val >= 1440) displayVal = `${format.number(val / 1440, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}d`;
          else if (val >= 60) displayVal = `${format.number(val / 60, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h`;
          else displayVal = `${format.number(val)}m`;
        }
        return (
          <div className="flex justify-between items-center gap-4 text-fg-secondary" key={item.name || item.dataKey}>
            <span className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: item.color }} />
              {item.name}
            </span>
            <strong className="font-semibold text-foreground">{displayVal}</strong>
          </div>
        );
      })}
    </div>
  );
}

export interface MetricProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
  trend?: string;
  negative?: boolean;
}

export function Metric({ icon, label, value, detail, trend, negative = false }: MetricProps) {
  const isDown = Boolean(trend?.startsWith('-'));
  const isUp = Boolean(trend?.startsWith('+'));

  let colorClass = "text-fg-dim";
  if (isDown) {
    colorClass = negative ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400";
  } else if (isUp) {
    colorClass = negative ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400";
  }

  return (
    <div className="flex flex-col min-w-0 px-3.5 py-3.5 sm:px-6 sm:py-5 border-b border-foreground/[0.06] odd:border-e [&:nth-last-child(-n+2)]:border-b-0 lg:border-b-0 lg:border-e lg:last:border-e-0">
      <div className="flex items-center gap-1.5 sm:gap-2 text-fg-dim text-[10px] font-medium uppercase tracking-widest min-w-0">
        <span className="shrink-0 text-fg-faint">{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-2.5 sm:mt-3 text-xl sm:text-2xl font-semibold tracking-tight tabular-nums text-foreground truncate">{value}</div>
      <div className="mt-1.5 sm:mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs">
        {trend && (
          <span className={`inline-flex items-center gap-0.5 shrink-0 tabular-nums ${colorClass}`}>
            {isDown && <ArrowDownRight size={12} />}
            {isUp && <ArrowUpRight size={12} />}
            {trend}
          </span>
        )}
        <span className="text-fg-subtle truncate">{detail}</span>
      </div>
    </div>
  );
}

export interface LegendProps {
  label: string;
  color: string;
}

export function Legend({ label, color }: LegendProps) {
  return (
    <div className="flex items-center gap-2 text-fg-dim text-xs">
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </div>
  );
}

export interface PanelHeaderProps {
  kicker: string;
  title: string;
  description: string;
}

export function PanelHeader({ kicker, title, description }: PanelHeaderProps) {
  return (
    <div className="mb-4">
      <div className="text-[10px] font-medium uppercase tracking-widest text-fg-faint mb-1">{kicker}</div>
      <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
      <p className="text-xs text-fg-dim mt-1">{description}</p>
    </div>
  );
}

export interface DistributionPanelProps {
  kicker: string;
  title: string;
  description: string;
  items: DistributionItem[];
  icon: React.ReactNode;
}

export function DistributionPanel({ kicker, title, description, items, icon }: DistributionPanelProps) {
  const format = useFormatter();
  return (
    <div className="flex flex-col p-4 sm:p-6 lg:border-e lg:border-foreground/[0.06] lg:last:border-e-0">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-widest text-fg-faint mb-1">{kicker}</div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
          <p className="text-xs text-fg-dim mt-1">{description}</p>
        </div>
        <span className="shrink-0 text-fg-faint">{icon}</span>
      </div>
      <div className="flex flex-col mt-2">
        {items?.map((item) => {
          const totalSegments = 40;
          const percentage = Math.min(item.percentage || 0, 100);
          const filledSegments = Math.round((percentage / 100) * totalSegments);

          return (
            <div className="mb-4 last:mb-0" key={item.name}>
              <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px] font-medium">
                <span className="truncate text-fg-muted">{item.name}</span>
                <span className="shrink-0 tabular-nums text-[#FF5722]">{format.number(item.servers)}</span>
              </div>
              <div className="flex gap-[2px] h-2">
                {Array.from({ length: totalSegments }).map((_, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-[1px] transition-colors"
                    style={{
                      backgroundColor: i < filledSegments ? '#FF5722' : 'var(--surface-strong)',
                      opacity: i < filledSegments ? 1 : 0.7
                    }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface PlanTableProps {
  planRevenueData: PlanRevenueItem[];
  currency?: string;
}

export function PlanTable({ planRevenueData, currency }: PlanTableProps) {
  const t = useTranslations('admin.dashboard');
  const format = useFormatter();
  return (
    <div className="w-full">
      <div className="hidden sm:grid grid-cols-[1.4fr_.8fr_.9fr_.5fr] gap-2 items-center border-b border-line pb-3 text-[10px] font-medium uppercase tracking-widest text-fg-faint">
        <span>{t('table.plan')}</span><span>{t('table.purchases')}</span><span>{t('table.revenue')}</span><span className="text-end">{t('table.share')}</span>
      </div>
      <div className="flex flex-col divide-y divide-line border-t border-line sm:border-t-0">
        {planRevenueData?.map((plan) => {
          const rowCurrency = (plan as PlanRevenueItem & { currency?: string }).currency || currency;
          return (
            <div className="flex items-start justify-between gap-3 py-3 text-xs text-fg-dim sm:grid sm:grid-cols-[1.4fr_.8fr_.9fr_.5fr] sm:gap-2 sm:items-center" key={`${plan.name}-${rowCurrency || ''}`}>
              <div className="min-w-0 sm:contents">
                <span className="flex min-w-0 items-center gap-2 text-fg-secondary">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FF5722]" />
                  <span className="truncate font-medium sm:font-normal">{plan.name}</span>
                </span>
                <span className="mt-0.5 block ps-3.5 text-[11px] text-fg-faint tabular-nums sm:mt-0 sm:ps-0 sm:text-xs sm:font-medium sm:text-fg-secondary">
                  {format.number(plan.purchases)}
                  <span className="ms-1 sm:hidden">{t('table.purchases')}</span>
                </span>
              </div>
              <div className="shrink-0 text-end sm:contents">
                <strong className="block font-medium tabular-nums text-fg-secondary sm:text-start">
                  {format.number(plan.revenue)} {rowCurrency}
                </strong>
                <span className="mt-0.5 block text-[11px] tabular-nums text-emerald-600 dark:text-emerald-400 sm:mt-0 sm:text-xs sm:text-end">
                  {format.number(plan.percentage)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
