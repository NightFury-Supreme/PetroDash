'use client';

import React from 'react';

interface ReferredUsersTableSkeletonProps {
  rows?: number;
}

export function ReferredUsersTableSkeleton({ rows = 5 }: ReferredUsersTableSkeletonProps) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex flex-col gap-2 px-4 py-4 sm:px-5 md:grid md:gap-4 md:grid-cols-[minmax(260px,1fr)_180px_140px] md:items-center md:py-5"
          aria-hidden="true"
        >
          <div className="flex items-start justify-between gap-3 md:contents">
            <div className="flex min-w-0 items-center gap-3 md:gap-4">
              <div className="h-9 w-9 md:h-10 md:w-10 shrink-0 rounded-full border border-foreground/[0.06] bg-surface animate-pulse" />
              <div className="min-w-0 space-y-1.5">
                <div className="h-3.5 w-28 rounded bg-surface-strong animate-pulse" />
                <div className="h-2.5 w-36 max-w-full rounded bg-surface-card animate-pulse" />
              </div>
            </div>

            <div className="shrink-0 space-y-1 pt-0.5 md:hidden">
              <div className="h-4 w-14 rounded bg-surface-strong animate-pulse ms-auto" />
              <div className="h-2.5 w-10 rounded bg-surface-card animate-pulse ms-auto" />
            </div>
          </div>

          <div className="ps-12 md:ps-0">
            <div className="h-3 w-24 rounded bg-surface-card animate-pulse" />
          </div>

          <div className="hidden md:flex md:justify-end">
            <div className="h-4 w-16 rounded bg-surface-strong animate-pulse" />
          </div>
        </div>
      ))}
    </>
  );
}

export default ReferredUsersTableSkeleton;
