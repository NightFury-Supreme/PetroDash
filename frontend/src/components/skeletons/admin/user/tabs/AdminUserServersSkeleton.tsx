'use client';

import React from 'react';

interface AdminUserServersSkeletonProps {
  showHeader?: boolean;
  rows?: number;
}

const SERVER_ROWS = [
  { nameW: 'w-32', idW: 'w-24', nodeW: 'w-20', eggW: 'w-24', cpuW: 'w-10', ramW: 'w-14', diskW: 'w-16' },
  { nameW: 'w-28', idW: 'w-20', nodeW: 'w-24', eggW: 'w-20', cpuW: 'w-10', ramW: 'w-14', diskW: 'w-14' },
  { nameW: 'w-36', idW: 'w-28', nodeW: 'w-20', eggW: 'w-24', cpuW: 'w-12', ramW: 'w-14', diskW: 'w-16' },
  { nameW: 'w-24', idW: 'w-20', nodeW: 'w-16', eggW: 'w-20', cpuW: 'w-10', ramW: 'w-12', diskW: 'w-14' },
];

export function AdminUserServersSkeleton({
  showHeader = true,
  rows = 4,
}: AdminUserServersSkeletonProps) {
  const displayRows = SERVER_ROWS.slice(0, rows);
  const cols = 'lg:grid-cols-[1.4fr_1fr_1fr_120px_72px_90px_96px_172px]';

  return (
    <div className="space-y-6 animate-in fade-in duration-200" aria-busy="true" aria-live="polite">
      <section>
        {showHeader && (
          <div className="mb-5">
            <div className="h-7 w-36 bg-surface-strong rounded animate-pulse" />
            <div className="h-4 w-60 bg-surface-card rounded animate-pulse mt-2" />
          </div>
        )}

        <div className="w-full mt-6">
          <div className={`hidden gap-4 lg:grid ${cols} border-b border-foreground/[0.06] px-5 pb-3`}>
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-8 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-10 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-10 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse ms-auto" />
          </div>

          <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
            {displayRows.map((row, i) => (
              <div key={i} className={`grid grid-cols-1 gap-4 px-5 py-4 ${cols} lg:items-center`}>
                <div className="min-w-0 space-y-1.5">
                  <div className={`h-4 ${row.nameW} bg-surface-strong rounded animate-pulse`} />
                  <div className={`h-2.5 ${row.idW} bg-surface-card rounded animate-pulse`} />
                </div>

                <div className="min-w-0 flex items-center gap-2">
                  <div className="w-4 h-3 rounded-[2px] bg-surface-card shrink-0 animate-pulse" />
                  <div className={`h-3.5 ${row.nodeW} bg-surface-strong rounded animate-pulse`} />
                </div>

                <div className="min-w-0 flex items-center gap-2">
                  <div className="w-4 h-4 rounded bg-surface-card shrink-0 animate-pulse" />
                  <div className={`h-3.5 ${row.eggW} bg-surface-strong rounded animate-pulse`} />
                </div>

                <div className="min-w-0">
                  <div className="h-4 w-16 rounded bg-surface-strong animate-pulse" />
                </div>

                <div className="min-w-0 flex items-center gap-1.5">
                  <div className="h-3 w-3 rounded bg-surface-card shrink-0 animate-pulse" />
                  <div className={`h-3.5 ${row.cpuW} bg-surface-strong rounded animate-pulse`} />
                </div>

                <div className="min-w-0 flex items-center gap-1.5">
                  <div className="h-3 w-3 rounded bg-surface-card shrink-0 animate-pulse" />
                  <div className={`h-3.5 ${row.ramW} bg-surface-strong rounded animate-pulse`} />
                </div>

                <div className="min-w-0 flex items-center gap-1.5">
                  <div className="h-3 w-3 rounded bg-surface-card shrink-0 animate-pulse" />
                  <div className={`h-3.5 ${row.diskW} bg-surface-strong rounded animate-pulse`} />
                </div>

                <div className="min-w-0 lg:text-end">
                  <div className="flex lg:justify-end gap-2">
                    <div className="h-7 w-7 rounded-md bg-surface-card animate-pulse" />
                    <div className="h-7 w-7 rounded-md bg-surface-card animate-pulse" />
                    <div className="h-7 w-7 rounded-md bg-surface-card animate-pulse" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default AdminUserServersSkeleton;
