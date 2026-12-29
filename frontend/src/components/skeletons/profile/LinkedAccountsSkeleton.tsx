import React from 'react';

export function LinkedAccountsSkeleton() {
  return (
    <div className="divide-y divide-foreground/[0.06] animate-in fade-in duration-200" aria-busy="true" aria-live="polite">
      {[0, 1].map((i) => (
        <div key={i} className="px-5 py-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-9 w-9 shrink-0 rounded-md bg-surface-card animate-pulse" />
              <div className="min-w-0 space-y-1.5">
                <div className="h-4 w-20 rounded bg-surface-strong animate-pulse" />
                <div className="h-3 w-48 max-w-full rounded bg-surface-card animate-pulse" />
              </div>
            </div>
            <div className="flex items-center justify-end gap-4 md:shrink-0">
              <div className="h-4 w-20 rounded bg-surface-card animate-pulse" />
              <div className="h-9 w-20 rounded-lg border border-line bg-surface-5 animate-pulse" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default LinkedAccountsSkeleton;
