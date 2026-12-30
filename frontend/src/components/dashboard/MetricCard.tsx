import React from 'react';

interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  bottomLabel: string;
  bottomValue: string;
  icon: React.ReactNode;
  borderClassName?: string;
}

export function MetricCard({
  title,
  value,
  subtitle,
  bottomLabel,
  bottomValue,
  icon,
  borderClassName = 'border-b border-foreground/[0.06] odd:border-e [&:nth-last-child(-n+2)]:border-b-0 lg:border-b-0 lg:border-e lg:last:border-e-0'
}: MetricCardProps) {
  return (
    <div className={`flex flex-col min-w-0 px-3.5 py-3.5 sm:px-6 sm:py-5 ${borderClassName}`}>
      <div className="flex items-center gap-1.5 sm:gap-2 text-fg-dim text-[10px] font-medium uppercase tracking-widest min-w-0">
        <span className="shrink-0 text-fg-faint">{icon}</span>
        <span className="truncate">{title}</span>
      </div>
      <div className="mt-2.5 sm:mt-3 flex items-baseline gap-1 min-w-0">
        <span className="text-xl sm:text-2xl font-semibold tracking-tight tabular-nums text-foreground truncate">{value}</span>
        {subtitle && <span className="text-fg-subtle text-[11px] sm:text-xs font-medium shrink-0">{subtitle}</span>}
      </div>
      <div className="mt-1.5 sm:mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs">
        <span className="text-fg-faint">{bottomLabel}:</span>
        <span className="text-fg-dim font-medium tabular-nums">{bottomValue}</span>
      </div>
    </div>
  );
}
