import React from 'react';

const INFO_ROWS = [
  { labelW: 'w-16', descW: 'w-40', valueW: 'w-9', isAvatar: true, hasBadge: false },
  { labelW: 'w-20', descW: 'w-36', valueW: 'w-24', isAvatar: false, hasBadge: false },
  { labelW: 'w-20', descW: 'w-40', valueW: 'w-28', isAvatar: false, hasBadge: false },
  { labelW: 'w-28', descW: 'w-48', valueW: 'w-36', isAvatar: false, hasBadge: true },
];

export function OverviewSkeleton() {
  return (
    <div className="w-full" aria-busy="true">
      <div className="divide-y divide-foreground/[0.06]">
        {INFO_ROWS.map((row, idx) => (
          <div key={idx} className="px-4 py-4 sm:px-5">
            <div className="flex flex-col gap-2.5 md:grid md:grid-cols-[minmax(250px,1fr)_1fr_auto] md:items-start md:gap-4">
              <div className="flex items-center justify-between gap-3 md:contents">
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center">
                    {row.isAvatar ? (
                      <div className="h-9 w-9 rounded-full bg-surface-card animate-pulse shrink-0" />
                    ) : (
                      <div className="h-4 w-4 rounded bg-surface-card animate-pulse" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div className={`h-4 ${row.labelW} max-w-full rounded bg-surface-strong animate-pulse`} />
                    <div className={`h-3.5 ${row.descW} max-w-full rounded bg-surface-card animate-pulse`} />
                  </div>
                </div>
                <div className="h-8 w-14 rounded-lg bg-surface-card animate-pulse shrink-0 md:hidden" />
              </div>
              {row.isAvatar ? (
                <div className="hidden md:block" />
              ) : (
                <div className="flex min-h-7 md:h-9 min-w-0 items-center md:justify-end gap-2 ps-[50px] md:ps-0">
                  <div className={`h-3.5 ${row.valueW} max-w-full rounded bg-surface-strong animate-pulse`} />
                  {row.hasBadge && (
                    <div className="h-4 w-4 rounded-full bg-surface-card animate-pulse shrink-0" />
                  )}
                </div>
              )}
              <div className="hidden md:flex items-center justify-end gap-2">
                <div className="h-9 w-[62px] rounded-lg bg-surface-card animate-pulse shrink-0" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default OverviewSkeleton;
