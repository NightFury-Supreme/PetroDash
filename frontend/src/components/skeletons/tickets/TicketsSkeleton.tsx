'use client';

import React from 'react';

const USER_SKELETON_ROWS = [
  { titleW: 'w-48', idW: 'w-14', catW: 'w-16', timeW: 'w-20', statusW: 'w-14', prioW: 'w-12' },
  { titleW: 'w-64', idW: 'w-12', catW: 'w-20', timeW: 'w-16', statusW: 'w-12', prioW: 'w-14' },
  { titleW: 'w-40', idW: 'w-14', catW: 'w-14', timeW: 'w-24', statusW: 'w-16', prioW: 'w-12' },
  { titleW: 'w-56', idW: 'w-12', catW: 'w-16', timeW: 'w-14', statusW: 'w-14', prioW: 'w-14' },
  { titleW: 'w-52', idW: 'w-14', catW: 'w-24', timeW: 'w-20', statusW: 'w-12', prioW: 'w-12' },
  { titleW: 'w-44', idW: 'w-12', catW: 'w-14', timeW: 'w-16', statusW: 'w-16', prioW: 'w-14' },
];

export default function TicketsSkeleton() {
  const cols = 'md:grid-cols-[1.5fr_1fr_1fr_100px_80px_120px]';

  return (
    <div className="w-full">
      <div className={`hidden gap-4 md:grid ${cols} border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-fg-faint`}>
        <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
        <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
        <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
        <div className="h-2.5 w-11 bg-surface-card rounded animate-pulse" />
        <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
        <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse ms-auto" />
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
        {USER_SKELETON_ROWS.map((row, i) => (
          <div
            key={i}
            className={`flex flex-col gap-3 px-4 py-4 sm:px-5 md:grid ${cols} md:gap-4 md:py-3.5 md:items-center`}
          >
            <div className="flex items-start justify-between gap-3 md:block md:min-w-0">
              <div className="min-w-0 flex-1">
                <div className="h-3.5 w-32 max-w-full bg-surface-strong rounded animate-pulse" />
                <div className="h-2.5 w-20 bg-surface-card font-mono rounded mt-1.5 animate-pulse" />
              </div>
              <div className="flex gap-1.5 shrink-0 md:hidden">
                <div className="w-7 h-7 rounded bg-foreground/[0.02] border border-foreground/[0.04] animate-pulse" />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-2 md:contents">
              <div className="min-w-0">
                <div className="h-2 w-12 bg-surface-card rounded animate-pulse mb-1 md:hidden" />
                <div className={`h-3.5 ${row.catW} rounded bg-surface-card animate-pulse`} />
              </div>

              <div className="min-w-0">
                <div className="h-2 w-12 bg-surface-card rounded animate-pulse mb-1 md:hidden" />
                <div className={`h-3.5 ${row.timeW} rounded bg-surface-card animate-pulse`} />
              </div>

              <div className="min-w-0">
                <div className="h-2 w-10 bg-surface-card rounded animate-pulse mb-1 md:hidden" />
                <div className="h-[22px] w-[58px] rounded bg-surface-strong animate-pulse" />
              </div>

              <div className="min-w-0">
                <div className="h-2 w-12 bg-surface-card rounded animate-pulse mb-1 md:hidden" />
                <div className="h-[20px] w-[46px] rounded bg-surface-strong animate-pulse" />
              </div>
            </div>

            <div className="hidden md:block min-w-0 md:text-end">
              <div className="flex justify-end gap-1.5">
                <div className="w-7 h-7 rounded bg-foreground/[0.02] border border-foreground/[0.04] animate-pulse" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
