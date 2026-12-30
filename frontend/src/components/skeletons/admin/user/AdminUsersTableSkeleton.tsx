'use client';

import React from 'react';

interface AdminUsersTableSkeletonProps {
  showHeader?: boolean;
  rows?: number;
}

const ROW_VARIATIONS = [
  { nameW: 'w-28', emailW: 'w-36', idW: 'w-24', coinsW: 'w-12' },
  { nameW: 'w-32', emailW: 'w-40', idW: 'w-28', coinsW: 'w-10' },
  { nameW: 'w-24', emailW: 'w-32', idW: 'w-20', coinsW: 'w-14' },
  { nameW: 'w-36', emailW: 'w-44', idW: 'w-26', coinsW: 'w-12' },
  { nameW: 'w-30', emailW: 'w-36', idW: 'w-22', coinsW: 'w-16' },
  { nameW: 'w-26', emailW: 'w-34', idW: 'w-24', coinsW: 'w-10' },
  { nameW: 'w-34', emailW: 'w-40', idW: 'w-28', coinsW: 'w-12' },
  { nameW: 'w-28', emailW: 'w-32', idW: 'w-22', coinsW: 'w-14' },
];

export function AdminUsersTableSkeleton({
  showHeader = false,
  rows = 8,
}: AdminUsersTableSkeletonProps) {
  const displayRows = ROW_VARIATIONS.slice(0, rows);

  return (
    <div className="w-full">
      {showHeader && (
        <div className="hidden gap-3 lg:grid lg:grid-cols-[1.6fr_1.1fr_84px_76px_90px_116px] border-b border-foreground/[0.06] px-4 pb-3">
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-10 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-10 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse ms-auto" />
        </div>
      )}

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
        {displayRows.map((variation, i) => (
          <div
            key={i}
            className="flex flex-col gap-3 px-4 py-4 lg:grid lg:gap-3 lg:py-5 lg:grid-cols-[1.6fr_1.1fr_84px_76px_90px_116px] lg:items-center"
          >
            <div className="flex items-start justify-between gap-3 lg:contents">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-surface border border-foreground/[0.06] animate-pulse shrink-0" />
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className={`h-3.5 ${variation.nameW} max-w-full bg-surface-strong rounded animate-pulse`} />
                  <div className={`h-2.5 ${variation.emailW} max-w-full bg-surface-card rounded animate-pulse`} />
                </div>
              </div>
              <div className="h-4 w-14 shrink-0 bg-surface-strong rounded-full animate-pulse lg:hidden" />
            </div>
            <div className={`hidden lg:block h-2.5 ${variation.idW} bg-surface-card rounded font-mono animate-pulse`} />
            <div className="hidden lg:block h-5 w-16 bg-surface-strong rounded-full animate-pulse" />
            <div className="flex items-center justify-between gap-3 ps-[42px] lg:contents lg:ps-0">
              <div className="flex items-center gap-4 lg:contents">
                <div className="h-3.5 w-8 bg-surface-strong rounded animate-pulse" />
                <div className={`h-3.5 ${variation.coinsW} bg-surface-strong rounded animate-pulse`} />
              </div>
              <div className="flex justify-end gap-1.5 shrink-0">
                <div className="w-7 h-7 rounded bg-foreground/[0.02] border border-foreground/[0.04] animate-pulse" />
                <div className="w-7 h-7 rounded bg-foreground/[0.02] border border-foreground/[0.04] animate-pulse" />
                <div className="w-7 h-7 rounded bg-surface animate-pulse" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default AdminUsersTableSkeleton;
