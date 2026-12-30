'use client';

import React from 'react';

export interface AdminEarnSkeletonProps {
  rows?: number;
}

export function AdminEarnSkeleton({ rows = 2 }: AdminEarnSkeletonProps) {
  const taskCols = 'lg:grid-cols-[1.6fr_2fr_110px_110px_110px_90px]';
  const discordCols = 'lg:grid-cols-[1.6fr_2.2fr_110px_110px_90px]';

  return (
    <div className="space-y-8 sm:space-y-10 animate-in fade-in duration-200" aria-busy="true" aria-live="polite">
      <section>
        <div className="mb-3 sm:mb-4 space-y-1.5">
          <div className="h-4 w-36 bg-surface-strong rounded animate-pulse" />
          <div className="h-3 w-64 max-w-full bg-surface-card rounded animate-pulse" />
        </div>
        <div className="w-full">
          <div className={`hidden gap-4 lg:grid ${taskCols} border-b border-foreground/[0.06] px-5 pb-3`}>
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-20 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse ms-auto" />
          </div>
          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
            <div className={`flex flex-col gap-3 px-4 py-4 sm:px-5 lg:grid ${taskCols} lg:gap-4 lg:items-center`}>
              <div className="flex items-start justify-between gap-3 lg:block lg:min-w-0">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="h-8 w-8 shrink-0 rounded-full bg-surface-card animate-pulse" />
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="w-28 max-w-full h-4 bg-surface-strong rounded animate-pulse" />
                    <div className="w-32 max-w-full h-3 bg-surface-card rounded animate-pulse" />
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0 lg:hidden">
                  <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
                </div>
              </div>
              <div className="hidden lg:block w-52 h-3.5 bg-surface-card rounded animate-pulse" />
              <div className="ps-11 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 lg:contents">
                <div className="space-y-1 lg:space-y-0">
                  <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse lg:hidden" />
                  <div className="w-16 h-4 bg-surface-strong rounded animate-pulse" />
                </div>
                <div className="space-y-1 lg:space-y-0">
                  <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse lg:hidden" />
                  <div className="w-16 h-4 bg-surface-card rounded animate-pulse" />
                </div>
                <div className="space-y-1 lg:space-y-0">
                  <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse lg:hidden" />
                  <div className="w-14 h-4 bg-surface-card rounded animate-pulse" />
                </div>
              </div>
              <div className="hidden lg:flex justify-end gap-1.5">
                <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-3 sm:mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="h-4 w-44 max-w-full bg-surface-strong rounded animate-pulse" />
            <div className="h-3 w-72 max-w-full bg-surface-card rounded animate-pulse" />
          </div>
          <div className="self-start sm:self-auto h-8 w-28 shrink-0 bg-surface-card rounded-md animate-pulse" />
        </div>
        <div className="w-full">
          <div className={`hidden gap-4 lg:grid ${discordCols} border-b border-foreground/[0.06] px-5 pb-3`}>
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-20 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse ms-auto" />
          </div>
          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
            {Array.from({ length: rows }).map((_, index) => (
              <div key={index} className={`flex flex-col gap-3 px-4 py-4 sm:px-5 lg:grid ${discordCols} lg:gap-4 lg:items-center`}>
                <div className="flex items-start justify-between gap-3 lg:block lg:min-w-0">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="h-8 w-8 shrink-0 rounded-full bg-surface-card animate-pulse" />
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="w-28 max-w-full h-4 bg-surface-strong rounded animate-pulse" />
                      <div className="w-36 max-w-full h-3 bg-surface-card rounded animate-pulse" />
                    </div>
                  </div>
                  <div className="flex gap-1.5 shrink-0 lg:hidden">
                    <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
                    <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
                  </div>
                </div>
                <div className="hidden lg:block w-56 h-3.5 bg-surface-card rounded animate-pulse" />
                <div className="ps-11 grid grid-cols-2 gap-x-4 gap-y-2.5 lg:contents">
                  <div className="space-y-1 lg:space-y-0">
                    <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse lg:hidden" />
                    <div className="w-16 h-4 bg-surface-strong rounded animate-pulse" />
                  </div>
                  <div className="space-y-1 lg:space-y-0">
                    <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse lg:hidden" />
                    <div className="w-14 h-4 bg-surface-card rounded animate-pulse" />
                  </div>
                </div>
                <div className="hidden lg:flex justify-end gap-1.5">
                  <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
                  <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default AdminEarnSkeleton;
