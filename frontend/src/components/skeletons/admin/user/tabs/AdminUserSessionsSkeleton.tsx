'use client';

import React from 'react';

export function AdminUserSessionsSkeleton() {
  return (
    <div className="w-full">
      <div className="hidden gap-4 grid-cols-[1fr_220px_72px] border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 md:grid">
        <div className="h-2.5 w-16 rounded bg-surface animate-pulse" />
        <div className="h-2.5 w-20 rounded bg-surface animate-pulse justify-self-end" />
        <div className="h-2.5 w-12 rounded bg-surface animate-pulse justify-self-end" />
      </div>
      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
        {[0, 1, 2].map((i) => (
          <div key={i} className="px-4 sm:px-5 py-4">
            <div className="flex flex-col gap-2 md:grid md:grid-cols-[1fr_220px_72px] md:items-center md:gap-4">
              <div className="flex items-start justify-between gap-2 md:contents">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center">
                    <div className="h-4 w-4 rounded bg-surface-strong animate-pulse" />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div className="h-4 w-32 max-w-full rounded bg-surface-strong animate-pulse" />
                    <div className="h-3 w-44 max-w-full rounded bg-surface animate-pulse" />
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1 md:hidden">
                  <div className="h-7 w-7 rounded bg-surface-card animate-pulse" />
                  <div className="h-7 w-7 rounded bg-surface-card animate-pulse" />
                </div>
              </div>
              <div className="ps-11 flex items-center md:ps-0 md:justify-end">
                <div className="h-3.5 w-28 rounded bg-surface animate-pulse" />
              </div>
              <div className="hidden md:flex items-center justify-end gap-2">
                <div className="h-7 w-7 rounded bg-surface-card animate-pulse" />
                <div className="h-7 w-7 rounded bg-surface-card animate-pulse" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default AdminUserSessionsSkeleton;
