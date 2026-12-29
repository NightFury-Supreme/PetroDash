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
          if (val >= 1440) displayVal = `${(val / 1440).toFixed(1)}d`;
          else if (val >= 60) displayVal = `${(val / 60).toFixed(1)}h`;
          else displayVal = `${val}m`;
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
    <div className="flex flex-col px-6 py-5 sm:border-r sm:border-foreground/[0.06] last:border-r-0">
      <div className="flex items-center gap-2 text-fg-dim text-[10px] font-medium uppercase tracking-widest">
        <span className="text-fg-faint">{icon}</span> {label}
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight text-foreground">{value}</div>
      <div className="mt-2 flex items-center gap-2 text-xs">
        <span className={`flex items-center gap-1 ${colorClass}`}>
          {isDown && <ArrowDownRight size={12} />}
          {isUp && <ArrowUpRight size={12} />}
          {trend}
        </span>
        <span className="text-fg-subtle">{detail}</span>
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
  return (
    <div className="flex flex-col p-6 lg:border-r lg:border-foreground/[0.06] last:border-r-0">
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-widest text-fg-faint mb-1">{kicker}</div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
          <p className="text-xs text-fg-dim mt-1">{description}</p>
        </div>
        <span className="text-fg-faint">{icon}</span>
      </div>
      <div className="flex flex-col mt-2">
        {items?.map((item) => {
          const totalSegments = 100;
          const percentage = Math.min(item.percentage || 0, 100);
          const filledSegments = Math.round((percentage / 100) * totalSegments);

          return (
            <div className="mb-4 last:mb-0" key={item.name}>
              <div className="mb-1.5 flex justify-between text-[11px] font-medium">
                <span className="text-fg-muted">{item.name}</span>
                <span className="text-[#FF5722]">{item.servers}</span>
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
      <div className="grid grid-cols-[1.4fr_.8fr_.9fr_.5fr] items-center border-b border-line pb-3 text-[10px] font-medium uppercase tracking-widest text-fg-faint">
        <span>{t('table.plan')}</span><span>{t('table.purchases')}</span><span>{t('table.revenue')}</span><span>{t('table.share')}</span>
      </div>
      <div className="flex flex-col">
        {planRevenueData?.map((plan) => {
          const rowCurrency = (plan as PlanRevenueItem & { currency?: string }).currency || currency;
          return (
            <div className="grid grid-cols-[1.4fr_.8fr_.9fr_.5fr] items-center border-b border-line py-3 text-xs text-fg-dim last:border-0" key={`${plan.name}-${rowCurrency || ''}`}>
              <span className="flex items-center gap-2 text-fg-secondary"><span className="h-1.5 w-1.5 rounded-full bg-[#FF5722]" />{plan.name}</span>
              <strong className="font-medium text-fg-secondary">{format.number(plan.purchases)}</strong>
              <strong className="font-medium text-fg-secondary">{format.number(plan.revenue)} {rowCurrency}</strong>
              <span className="text-emerald-600 dark:text-emerald-400">{plan.percentage}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
