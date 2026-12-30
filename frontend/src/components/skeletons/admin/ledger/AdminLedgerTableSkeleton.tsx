import React from 'react';

export function AdminLedgerTableSkeleton() {
  const cols = 'lg:grid-cols-[1.3fr_1.5fr_1.2fr_105px_125px_110px_90px]';

  return (
    <div className="w-full">
      <div className={`hidden gap-4 ${cols} border-b border-foreground/[0.06] px-5 pb-3 lg:grid items-center`}>
        <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
        <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
        <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
        <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
        <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
        <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
        <div className="h-2.5 w-10 bg-surface-card rounded animate-pulse ms-auto" />
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
        {Array.from({ length: 6 }).map((_, rowIndex) => (
          <div
            key={rowIndex}
            className={`flex flex-col gap-3 px-4 py-4 sm:px-5 lg:grid lg:gap-4 ${cols} lg:items-center`}
          >
            <div className="flex items-start justify-between gap-3 lg:contents">
              <div className="min-w-0 space-y-1.5">
                <div className="h-3.5 w-32 max-w-full bg-surface-strong rounded animate-pulse" />
                <div className="h-2.5 w-24 bg-surface-card rounded animate-pulse" />
              </div>
              <div className="h-4 w-16 shrink-0 rounded bg-surface-strong animate-pulse lg:hidden" />
            </div>

            <div className="flex items-center justify-between gap-3 lg:contents">
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 shrink-0 rounded-full bg-surface border border-foreground/[0.06] animate-pulse" />
                <div className="space-y-1">
                  <div className="h-3 w-20 bg-surface-strong rounded animate-pulse" />
                  <div className="hidden lg:block h-2.5 w-28 bg-surface-card rounded animate-pulse" />
                </div>
              </div>
              <div className="h-4 w-16 rounded bg-surface-strong animate-pulse lg:hidden" />
            </div>

            <div className="flex items-center gap-2.5 lg:contents">
              <div className="h-3.5 w-24 bg-surface-strong rounded animate-pulse" />
              <div className="h-3.5 w-14 bg-surface-card rounded animate-pulse" />
            </div>

            <div className="hidden lg:block h-4 w-16 bg-surface-strong rounded animate-pulse" />
            <div className="hidden lg:block h-5 w-16 bg-surface-strong rounded animate-pulse" />

            <div className="flex items-center justify-end gap-1.5">
              <div className="w-7 h-7 bg-foreground/[0.02] border border-foreground/[0.04] rounded animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default AdminLedgerTableSkeleton;
