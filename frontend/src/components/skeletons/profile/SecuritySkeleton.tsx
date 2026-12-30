import React from 'react';

const SECURITY_ROWS = [
  { titleW: 'w-24', descW: 'w-48', actionClass: 'h-8 md:h-9 w-28 rounded-lg' },
  { titleW: 'w-28', descW: 'w-56', actionClass: 'h-5 w-16 rounded-full' },
  { titleW: 'w-40 sm:w-48', descW: 'w-56 sm:w-64', actionClass: 'h-6 w-11 rounded-full' },
];

export function SecuritySkeleton() {
  return (
    <div className="w-full" aria-busy="true">
      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
        {SECURITY_ROWS.map((row, idx) => (
          <div key={idx} className="px-4 sm:px-5 py-4">
            <div className="flex items-center justify-between gap-3 md:gap-4">
              <div className="flex min-w-0 flex-1 items-start md:items-center gap-3">
                <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center">
                  <div className="h-4 w-4 rounded bg-surface-card animate-pulse" />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className={`h-4 ${row.titleW} max-w-full rounded bg-surface-strong animate-pulse`} />
                  <div className={`h-3.5 ${row.descW} max-w-full rounded bg-surface-card animate-pulse`} />
                </div>
              </div>
              <div className="flex shrink-0 items-center justify-end gap-2.5 sm:gap-3">
                <div className={`${row.actionClass} bg-surface-card animate-pulse shrink-0`} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default SecuritySkeleton;
