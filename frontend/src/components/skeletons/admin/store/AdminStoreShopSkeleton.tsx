'use client';

import React from 'react';

export interface AdminStoreShopSkeletonProps {
  rows?: number;
}

export function AdminStoreShopSkeleton({ rows = 6 }: AdminStoreShopSkeletonProps) {
  return (
    <div className="space-y-6 animate-in fade-in duration-300" aria-busy="true" aria-live="polite">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="h-10 w-full shrink-0 sm:flex-1 sm:shrink rounded-lg border border-foreground/[0.07] bg-foreground/[0.02] px-3.5 flex items-center gap-2.5">
          <div className="h-3.5 w-3.5 shrink-0 rounded bg-surface-card animate-pulse" />
          <div className="h-3 w-40 max-w-full bg-surface-card rounded animate-pulse" />
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="h-10 flex-1 min-w-0 sm:flex-none sm:w-[140px] rounded-lg bg-surface-1 border border-foreground/[0.07] animate-pulse" />
          <div className="h-10 flex-1 min-w-0 sm:flex-none sm:w-[150px] rounded-lg bg-surface-1 border border-foreground/[0.07] animate-pulse" />
        </div>
      </div>

      <div className="w-full">
        <div className="hidden gap-4 grid-cols-[2fr_1fr_1fr_1fr_1fr_100px] border-b border-foreground/[0.06] px-5 pb-3 md:grid items-center">
          <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-10 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse ms-auto" />
        </div>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
          {Array.from({ length: rows }).map((_, index) => (
            <div
              key={index}
              className="flex flex-col gap-3 px-4 py-4 sm:px-5 md:grid md:grid-cols-[2fr_1fr_1fr_1fr_1fr_100px] md:gap-4 md:items-center"
            >
              <div className="flex items-start justify-between gap-3 md:contents">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="h-9 w-9 md:h-10 md:w-10 shrink-0 rounded-lg bg-surface border border-foreground/[0.04] animate-pulse" />
                  <div className="min-w-0 flex flex-col gap-1.5">
                    <div className="h-4 w-24 bg-surface-strong rounded animate-pulse" />
                    <div className="h-2.5 w-32 max-w-full bg-surface-card rounded animate-pulse" />
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 md:hidden">
                  <div className="h-4 w-14 rounded bg-surface-strong animate-pulse" />
                  <div className="h-7 w-7 rounded-md bg-surface-card animate-pulse" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 ps-12 md:contents md:ps-0">
                <div className="space-y-1">
                  <div className="h-2 w-10 rounded bg-surface-card animate-pulse md:hidden" />
                  <div className="h-3.5 w-14 bg-surface-strong rounded animate-pulse" />
                </div>
                <div className="space-y-1">
                  <div className="h-2 w-8 rounded bg-surface-card animate-pulse md:hidden" />
                  <div className="h-3.5 w-12 bg-surface-strong rounded animate-pulse" />
                </div>
                <div className="space-y-1">
                  <div className="h-2 w-8 rounded bg-surface-card animate-pulse md:hidden" />
                  <div className="h-3.5 w-8 bg-surface-strong rounded animate-pulse" />
                </div>
              </div>

              <div className="hidden md:flex items-center">
                <div className="h-5 w-16 rounded-full bg-surface border border-foreground/[0.04] animate-pulse" />
              </div>

              <div className="hidden md:flex justify-end">
                <div className="w-7 h-7 rounded-md bg-foreground/[0.02] border border-foreground/[0.04] animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default AdminStoreShopSkeleton;
