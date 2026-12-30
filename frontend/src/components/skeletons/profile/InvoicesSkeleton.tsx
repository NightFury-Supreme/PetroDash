import React from 'react';

interface InvoicesSkeletonProps {
  showHeader?: boolean;
}

const SKELETON_ROWS = [
  { idW: 'w-32', dateW: 'w-20', planW: 'w-24', amountW: 'w-16' },
  { idW: 'w-28', dateW: 'w-24', planW: 'w-32', amountW: 'w-14' },
  { idW: 'w-36', dateW: 'w-20', planW: 'w-20', amountW: 'w-16' },
  { idW: 'w-30', dateW: 'w-24', planW: 'w-28', amountW: 'w-14' },
  { idW: 'w-34', dateW: 'w-20', planW: 'w-24', amountW: 'w-16' },
];

export function InvoicesSkeleton({ showHeader = false }: InvoicesSkeletonProps) {
  return (
    <div className="w-full" aria-busy="true">
      {showHeader && (
        <div className="hidden gap-4 grid-cols-[1.8fr_1fr_1.5fr_1fr_1fr_70px] border-b border-foreground/[0.06] px-5 pb-3 md:grid">
          <div className="h-2.5 w-16 rounded bg-surface-card animate-pulse" />
          <div className="h-2.5 w-12 rounded bg-surface-card animate-pulse" />
          <div className="h-2.5 w-14 rounded bg-surface-card animate-pulse" />
          <div className="h-2.5 w-14 rounded bg-surface-card animate-pulse" />
          <div className="h-2.5 w-12 rounded bg-surface-card animate-pulse" />
          <div className="h-2.5 w-10 rounded bg-surface-card animate-pulse ms-auto" />
        </div>
      )}
      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
        {SKELETON_ROWS.map((row, i) => (
          <div
            key={i}
            className="flex flex-col gap-2.5 px-4 py-4 sm:px-5 md:grid md:gap-4 md:py-5 md:grid-cols-[1.8fr_1fr_1.5fr_1fr_1fr_70px] md:items-center"
          >
            <div className="flex items-start justify-between gap-3 md:contents">
              <div className="min-w-0 md:order-1 space-y-1.5">
                <div className={`h-4 ${row.planW} max-w-full rounded bg-surface-strong animate-pulse md:hidden`} />
                <div className={`h-3 ${row.idW} max-w-full rounded bg-surface-card animate-pulse`} />
              </div>
              <div className={`h-4 ${row.amountW} shrink-0 rounded bg-surface-strong animate-pulse md:hidden`} />
            </div>

            <div className="hidden md:block md:order-2 min-w-0">
              <div className={`h-3.5 ${row.dateW} rounded bg-surface-card animate-pulse`} />
            </div>
            <div className="hidden md:block md:order-3 min-w-0">
              <div className={`h-3.5 ${row.planW} rounded bg-surface-strong animate-pulse`} />
            </div>
            <div className="hidden md:block md:order-4 min-w-0">
              <div className={`h-3.5 ${row.amountW} rounded bg-surface-strong animate-pulse`} />
            </div>

            <div className="flex items-center justify-between gap-3 md:contents">
              <div className="flex items-center gap-3 md:order-5">
                <div className={`h-3 ${row.dateW} rounded bg-surface-card animate-pulse md:hidden`} />
                <div className="h-5 w-20 rounded bg-surface-strong animate-pulse" />
              </div>
              <div className="shrink-0 md:order-6 md:text-end">
                <div className="inline-flex h-4 w-4 rounded bg-surface-card animate-pulse md:ms-auto" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default InvoicesSkeleton;
