import React from 'react';

interface SkeletonRowConfig {
  isCurrent: boolean;
  deviceW: string;
  typeW: string;
  browserW: string;
  locationW: string;
}

const SKELETON_ROWS: SkeletonRowConfig[] = [
  { isCurrent: true, deviceW: 'w-32', typeW: 'w-14', browserW: 'w-24', locationW: 'w-28' },
  { isCurrent: false, deviceW: 'w-28', typeW: 'w-12', browserW: 'w-20', locationW: 'w-24' },
  { isCurrent: false, deviceW: 'w-36', typeW: 'w-12', browserW: 'w-24', locationW: 'w-28' },
];

export function ActiveSessionsSkeleton({ showHeader = true }: { showHeader?: boolean }) {
  return (
    <div className="w-full" aria-busy="true">
      {showHeader && (
        <div className="hidden gap-4 grid-cols-[1fr_220px_72px] border-b border-foreground/[0.06] px-5 pb-3 md:grid">
          <div className="h-2.5 w-12 rounded bg-surface-card animate-pulse" />
          <div className="h-2.5 w-16 rounded bg-surface-card animate-pulse md:ms-auto" />
          <div className="h-2.5 w-10 rounded bg-surface-card animate-pulse ms-auto" />
        </div>
      )}
      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
        {SKELETON_ROWS.map((row, idx) => (
          <div key={idx} className="px-4 sm:px-5 py-4">
            <div className="flex flex-col gap-2 md:grid md:grid-cols-[1fr_220px_72px] md:items-center md:gap-4">
              <div className="flex items-start justify-between gap-2 md:contents">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center">
                    <div className="h-4 w-4 rounded bg-surface-card animate-pulse" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className={`h-4 ${row.deviceW} max-w-full rounded bg-surface-strong animate-pulse`} />
                      {row.isCurrent && (
                        <div className="h-3.5 w-16 rounded bg-surface-card animate-pulse" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5">
                      <div className={`h-3 ${row.typeW} rounded bg-surface-card animate-pulse`} />
                      <span className="text-fg-faint text-xs">•</span>
                      <div className={`h-3 ${row.browserW} rounded bg-surface-card animate-pulse`} />
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-1 md:hidden">
                  {!row.isCurrent && (
                    <div className="w-7 h-7 rounded bg-surface-card animate-pulse shrink-0" />
                  )}
                  <div className="w-7 h-7 rounded bg-surface-card animate-pulse shrink-0" />
                </div>
              </div>

              <div className="min-w-0 ps-11 flex items-center md:ps-0 md:justify-end">
                <div className="flex items-center gap-1.5 md:justify-end">
                  <div className="h-3 w-3 rounded bg-surface-card animate-pulse shrink-0" />
                  <div className={`h-3 ${row.locationW} rounded bg-surface-card animate-pulse`} />
                </div>
              </div>

              <div className="hidden md:flex items-center justify-end gap-2">
                {!row.isCurrent && (
                  <div className="w-7 h-7 rounded bg-surface-card animate-pulse shrink-0" />
                )}
                <div className="w-7 h-7 rounded bg-surface-card animate-pulse shrink-0" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ActiveSessionsSkeleton;
