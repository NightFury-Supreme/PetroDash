import React from 'react';

interface ActivityLogSkeletonProps {
  showHeader?: boolean;
}

const SKELETON_ROWS = [
  { actionW: 'w-36', subW: 'w-24', ipW: 'w-28', uaW: 'w-32', dateW: 'w-24' },
  { actionW: 'w-44', subW: 'w-28', ipW: 'w-24', uaW: 'w-36', dateW: 'w-20' },
  { actionW: 'w-32', subW: 'w-20', ipW: 'w-32', uaW: 'w-28', dateW: 'w-24' },
  { actionW: 'w-40', subW: 'w-24', ipW: 'w-24', uaW: 'w-32', dateW: 'w-20' },
  { actionW: 'w-36', subW: 'w-28', ipW: 'w-28', uaW: 'w-36', dateW: 'w-24' },
];

export function ActivityLogSkeleton({ showHeader = false }: ActivityLogSkeletonProps) {
  return (
    <div className="w-full">
      {showHeader && (
        <div className="hidden md:grid grid-cols-[2fr_1.5fr_110px_140px_96px_44px] gap-4 px-5 pb-3 border-b border-foreground/[0.06] text-[9px] uppercase tracking-[0.13em] text-foreground/30">
          <div className="h-2.5 w-14 rounded bg-surface-card animate-pulse" />
          <div className="h-2.5 w-20 rounded bg-surface-card animate-pulse" />
          <div className="h-2.5 w-12 rounded bg-surface-card animate-pulse" />
          <div className="h-2.5 w-12 rounded bg-surface-card animate-pulse" />
          <div className="h-2.5 w-14 rounded bg-surface-card animate-pulse" />
          <div className="h-2.5 w-6 rounded bg-surface-card animate-pulse ms-auto" />
        </div>
      )}
      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
        {SKELETON_ROWS.map((row, i) => (
          <div
            key={i}
            className="flex flex-col gap-2 px-4 py-4 sm:px-5 md:grid md:grid-cols-[2fr_1.5fr_110px_140px_96px_44px] md:gap-4 md:items-center"
          >
            <div className="flex items-start justify-between gap-2.5 md:contents">
              <div className="min-w-0">
                <div className={`h-4 ${row.actionW} max-w-full rounded bg-surface-strong animate-pulse`} />
                <div className={`h-2.5 ${row.subW} max-w-full rounded bg-surface-card animate-pulse mt-1.5`} />
              </div>
              <div className="flex shrink-0 items-center gap-1.5 md:hidden">
                <div className="h-4 w-14 rounded bg-surface-strong animate-pulse" />
                <div className="w-6 h-6 rounded bg-surface animate-pulse" />
              </div>
            </div>
            <div className="min-w-0">
              <div className={`h-3.5 ${row.ipW} max-w-full rounded bg-surface-strong animate-pulse`} />
              <div className={`hidden md:block h-2.5 ${row.uaW} rounded bg-surface-card animate-pulse mt-1`} />
            </div>
            <div className="hidden md:block min-w-0">
              <div className="h-5 w-16 rounded-full bg-surface border border-foreground/[0.06] animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className={`h-3 ${row.dateW} rounded bg-surface-card animate-pulse`} />
            </div>
            <div className="min-w-0 hidden md:block">
              <div className="h-3.5 w-16 rounded bg-surface-card animate-pulse" />
            </div>
            <div className="hidden md:flex md:justify-end">
              <div className="w-6 h-6 rounded bg-surface animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ActivityLogSkeleton;
