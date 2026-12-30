'use client';

import React from 'react';

export function AdminBillingSubscriptionsSkeleton({ rows = 6 }: { rows?: number }) {
  const cols = 'lg:grid-cols-[minmax(180px,1.35fr)_minmax(140px,1.15fr)_minmax(130px,1fr)_105px_120px_120px_92px]';

  return (
    <div className="space-y-6 animate-in fade-in duration-200" aria-busy="true" aria-live="polite">
      <div className="space-y-1.5">
        <div className="h-6 w-36 rounded bg-surface-strong animate-pulse" />
        <div className="h-3.5 w-72 max-w-full rounded bg-surface-card animate-pulse" />
      </div>

      <section className="grid grid-cols-2 border-y border-foreground/[0.06] lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="flex min-w-0 flex-col gap-2 border-b border-foreground/[0.06] px-3.5 py-3.5 odd:border-e [&:nth-last-child(-n+2)]:border-b-0 sm:px-5 sm:py-4 lg:border-b-0 lg:border-e lg:last:border-e-0"
          >
            <div className="h-3 w-16 rounded bg-surface-card animate-pulse" />
            <div className="h-6 w-10 rounded bg-surface-strong animate-pulse" />
          </div>
        ))}
      </section>

      <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:gap-[10px]">
        <div className="h-[42px] w-full shrink-0 sm:flex-1 sm:shrink rounded-[7px] border border-line-subtle bg-surface-1 px-[13px] flex items-center gap-2.5">
          <div className="h-3.5 w-3.5 shrink-0 rounded bg-surface-card animate-pulse" />
          <div className="h-3 w-48 max-w-full rounded bg-surface-card animate-pulse" />
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="h-[42px] flex-1 min-w-0 sm:flex-none sm:w-[160px] rounded-lg border border-line-subtle bg-surface-1 animate-pulse" />
          <div className="h-[42px] flex-1 min-w-0 sm:flex-none sm:w-[150px] rounded-lg border border-line-subtle bg-surface-1 animate-pulse" />
        </div>
      </div>

      <div className="w-full">
        <div className={`hidden gap-4 ${cols} border-b border-foreground/[0.06] px-5 pb-3 lg:grid`}>
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className={`h-2.5 w-14 rounded bg-surface-card animate-pulse ${i === 6 ? 'ms-auto' : ''}`} />
          ))}
        </div>
        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className={`flex flex-col gap-3 px-4 py-4 sm:px-5 lg:grid lg:gap-4 ${cols} lg:items-center`}>
              <div className="flex items-start justify-between gap-3 lg:contents">
                <div className="min-w-0 space-y-1.5">
                  <div className="h-3.5 w-36 max-w-full rounded bg-surface-strong animate-pulse" />
                  <div className="h-2.5 w-24 rounded bg-surface-card animate-pulse" />
                </div>
                <div className="h-4 w-16 shrink-0 rounded bg-surface-strong animate-pulse lg:hidden" />
              </div>
              <div className="space-y-1.5">
                <div className="h-3.5 w-24 rounded bg-surface-strong animate-pulse" />
                <div className="h-2.5 w-32 max-w-full rounded bg-surface-card animate-pulse" />
              </div>
              <div className="grid grid-cols-2 gap-3 lg:contents">
                <div className="order-1 space-y-1.5 lg:order-none">
                  <div className="h-3.5 w-24 rounded bg-surface-strong animate-pulse" />
                  <div className="h-2.5 w-16 rounded bg-surface-card animate-pulse" />
                </div>
                <div className="order-3 col-span-2 h-3.5 w-16 rounded bg-surface-card animate-pulse lg:col-span-1 lg:order-none" />
                <div className="order-2 space-y-1.5 lg:order-none">
                  <div className="h-3.5 w-16 ms-auto lg:ms-0 rounded bg-surface-strong animate-pulse" />
                  <div className="h-2.5 w-12 ms-auto lg:ms-0 rounded bg-surface-card animate-pulse" />
                </div>
              </div>
              <div className="hidden lg:block h-4 w-16 rounded bg-surface-card animate-pulse" />
              <div className="flex justify-end gap-1.5">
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
