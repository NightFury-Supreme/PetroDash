'use client';

import React from 'react';

const REFERRED_ROWS = [
  { nameW: 'w-28', emailW: 'w-40', dateW: 'w-24' },
  { nameW: 'w-32', emailW: 'w-44', dateW: 'w-20' },
  { nameW: 'w-24', emailW: 'w-36', dateW: 'w-24' },
];

export function AdminUserReferralsSkeleton() {
  return (
    <div className="space-y-8">
      <section className="grid grid-cols-1 divide-y divide-foreground/[0.06] sm:grid-cols-3 sm:divide-y-0 border-y border-foreground/[0.06]">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-3 px-4 py-3.5 sm:block sm:px-5 sm:py-5 sm:border-e sm:border-foreground/[0.06] sm:last:border-e-0"
          >
            <div className="h-3 w-24 bg-surface-card rounded animate-pulse" />
            <div className="h-6 sm:h-7 w-20 bg-surface-strong rounded animate-pulse sm:mt-1.5" />
          </div>
        ))}
      </section>

      <section>
        <div className="divide-y divide-foreground/[0.06]">
          <div className="px-4 sm:px-5 py-4">
            <div className="flex flex-col gap-2.5 md:grid md:gap-4 md:grid-cols-[minmax(250px,1fr)_1fr_auto] md:items-start">
              <div className="flex items-center justify-between gap-3 md:contents">
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center">
                    <div className="h-4 w-4 rounded bg-surface-card animate-pulse" />
                  </div>
                  <div className="min-w-0">
                    <div className="h-4 w-28 max-w-full bg-surface-strong rounded animate-pulse" />
                    <div className="h-3.5 w-56 max-w-full bg-surface-card rounded animate-pulse mt-0.5" />
                  </div>
                </div>
                <div className="h-8 w-[64px] shrink-0 rounded-lg border border-foreground/[0.06] bg-surface animate-pulse md:hidden" />
              </div>

              <div className="flex min-h-7 md:h-9 min-w-0 items-center md:justify-end gap-2 ps-[50px] md:ps-0">
                <div className="h-4 w-24 bg-surface-strong rounded animate-pulse" />
              </div>

              <div className="hidden md:flex items-center justify-end">
                <div className="h-9 w-[68px] rounded-lg border border-foreground/[0.06] bg-surface animate-pulse" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4 sm:mb-5 flex items-end justify-between border-t border-foreground/[0.06] pt-6 sm:pt-7">
          <div className="min-w-0">
            <div className="h-6 w-36 max-w-full bg-surface-strong rounded animate-pulse" />
            <div className="h-4 w-56 max-w-full bg-surface-card rounded animate-pulse mt-2" />
          </div>
        </div>

        <div className="hidden gap-4 grid-cols-[minmax(200px,1fr)_180px_120px] border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 md:grid">
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse ms-auto" />
        </div>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
          {REFERRED_ROWS.map((row, i) => (
            <div
              key={i}
              className="flex flex-col gap-2 px-4 py-4 sm:px-5 md:grid md:gap-4 md:grid-cols-[minmax(200px,1fr)_180px_120px] md:items-center"
            >
              <div className="flex items-center justify-between gap-3 md:contents">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="h-8 w-8 shrink-0 rounded-full bg-surface border border-foreground/[0.06]" />
                  <div className="min-w-0">
                    <div className={`h-4 ${row.nameW} max-w-full bg-surface-strong rounded animate-pulse`} />
                    <div className={`h-3 ${row.emailW} max-w-full bg-surface-card rounded animate-pulse mt-1`} />
                  </div>
                </div>
                <div className="h-8 w-[68px] shrink-0 rounded border border-foreground/[0.06] bg-surface animate-pulse md:hidden" />
              </div>

              <div className="ps-11 md:ps-0">
                <div className={`h-3.5 ${row.dateW} bg-surface-strong rounded animate-pulse`} />
              </div>

              <div className="hidden md:flex justify-end">
                <div className="h-8 w-[72px] rounded border border-foreground/[0.06] bg-surface animate-pulse" />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-foreground/[0.06] pt-5">
          <div className="h-3 w-40 bg-surface-card rounded animate-pulse" />
          <div className="flex items-center gap-1">
            <div className="h-8 w-8 rounded-md border border-foreground/[0.06] bg-surface animate-pulse" />
            <div className="h-8 w-8 rounded-md bg-surface-strong animate-pulse" />
            <div className="h-8 w-8 rounded-md border border-foreground/[0.06] bg-surface animate-pulse" />
          </div>
        </div>
      </section>
    </div>
  );
}

export default AdminUserReferralsSkeleton;
