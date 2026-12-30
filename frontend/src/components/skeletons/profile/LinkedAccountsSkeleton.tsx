import React from 'react';

export function LinkedAccountsSkeleton() {
  return (
    <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]" aria-busy="true" aria-live="polite">
      {[0, 1].map((i) => (
        <div key={i} className="px-4 sm:px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-8 w-8 shrink-0 rounded-md bg-surface-card animate-pulse" />
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="h-4 w-16 rounded bg-surface-strong animate-pulse" />
                  <div className="h-3 w-16 rounded bg-surface-card animate-pulse" />
                </div>
                <div className="h-3 w-36 sm:w-48 max-w-full rounded bg-surface-card animate-pulse" />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="h-8 md:h-9 w-20 rounded-lg bg-surface-card animate-pulse" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default LinkedAccountsSkeleton;
