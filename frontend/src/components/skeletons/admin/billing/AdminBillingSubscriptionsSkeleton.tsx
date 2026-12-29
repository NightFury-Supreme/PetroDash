'use client';

import React from 'react';

export function AdminBillingSubscriptionsSkeleton({ rows = 6 }: { rows?: number }) {
  const cols = 'lg:grid-cols-[minmax(180px,1.35fr)_minmax(140px,1.15fr)_minmax(130px,1fr)_105px_120px_120px_92px]';

  return (
    <div className="space-y-6 animate-in fade-in duration-200" aria-busy="true" aria-live="polite">
      <div className="space-y-1.5">
        <div className="h-6 w-36 rounded bg-surface-strong animate-pulse" />
        <div className="h-3.5 w-72 rounded bg-surface-card animate-pulse" />
      </div>

      <section className="grid grid-cols-1 divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2 px-5 py-4 sm:border-e sm:border-foreground/[0.06] sm:last:border-e-0">
            <div className="h-3 w-16 rounded bg-surface-card animate-pulse" />
            <div className="h-6 w-10 rounded bg-surface-strong animate-pulse" />
          </div>
        ))}
      </section>

      <div className="flex flex-col items-center gap-[10px] sm:flex-row">
        <div className="h-[42px] w-full flex-1 rounded-[7px] border border-line-subtle bg-surface-1 px-[13px] flex items-center gap-2.5">
          <div className="h-3.5 w-3.5 rounded bg-surface-card animate-pulse" />
          <div className="h-3 w-48 rounded bg-surface-card animate-pulse" />
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="h-[42px] flex-1 sm:w-[155px] rounded-lg border border-line-subtle bg-surface-1 animate-pulse" />
          <div className="h-[42px] flex-1 sm:w-[150px] rounded-lg border border-line-subtle bg-surface-1 animate-pulse" />
        </div>
      </div>

      <div className="w-full">
        <div className={`hidden gap-4 ${cols} border-b border-foreground/[0.06] px-5 pb-3 lg:grid`}>
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className={`h-2.5 w-14 rounded bg-surface-card animate-pulse ${i === 6 ? 'ms-auto' : ''}`} />
          ))}
        </div>
        <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className={`grid grid-cols-1 gap-4 px-5 py-4 lg:grid ${cols} lg:items-center`}>
              <div className="space-y-1.5">
                <div className="h-3.5 w-36 rounded bg-surface-strong animate-pulse" />
                <div className="h-2.5 w-24 rounded bg-surface-card animate-pulse" />
              </div>
              <div className="space-y-1.5">
                <div className="h-3.5 w-24 rounded bg-surface-strong animate-pulse" />
                <div className="h-2.5 w-32 rounded bg-surface-card animate-pulse" />
              </div>
              <div className="space-y-1.5">
                <div className="h-3.5 w-24 rounded bg-surface-strong animate-pulse" />
                <div className="h-2.5 w-16 rounded bg-surface-card animate-pulse" />
              </div>
              <div className="h-3.5 w-16 rounded bg-surface-card animate-pulse" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-16 rounded bg-surface-strong animate-pulse" />
                <div className="h-2.5 w-12 rounded bg-surface-card animate-pulse" />
              </div>
              <div className="h-3.5 w-16 rounded bg-surface-card animate-pulse" />
              <div className="flex gap-1.5 lg:justify-end">
                <div className="h-7 w-7 rounded-md bg-surface-card animate-pulse" />
                <div className="h-7 w-7 rounded-md bg-surface-card animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default AdminBillingSubscriptionsSkeleton;
