import React from 'react';

interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  bottomLabel: string;
  bottomValue: string;
  icon: React.ReactNode;
}

export function MetricCard({
  title,
  value,
  subtitle,
  bottomLabel,
  bottomValue,
  icon
}: MetricCardProps) {
  return (
    <div className="flex flex-col px-6 py-5 sm:border-r sm:border-foreground/[0.06] last:border-r-0">
      <div className="flex items-center gap-2 text-fg-dim text-[10px] font-medium uppercase tracking-widest">
        <span className="text-fg-faint">{icon}</span> {title}
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tracking-tight text-foreground">{value}</span>
        {subtitle && <span className="text-fg-subtle text-xs font-medium">{subtitle}</span>}
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs">
        <span className="text-fg-faint">{bottomLabel}:</span>
        <span className="text-fg-dim font-medium">{bottomValue}</span>
      </div>
    </div>
  );
}
