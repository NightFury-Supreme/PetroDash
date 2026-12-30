'use client';

import React from 'react';

export interface AdminStoreCouponsSkeletonProps {
  rows?: number;
}

export function AdminStoreCouponsSkeleton({ rows = 6 }: AdminStoreCouponsSkeletonProps) {
  return (
    <div className="space-y-6 animate-in fade-in duration-300" aria-busy="true" aria-live="polite">
      <div className="mb-4 sm:mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="h-6 w-24 bg-surface-strong rounded animate-pulse" />
          <div className="h-3.5 w-56 max-w-full bg-surface-card rounded animate-pulse mt-0.5" />
        </div>
        <div className="flex items-center self-start sm:self-auto shrink-0">
          <div className="h-8 w-36 bg-[#FF5722]/20 border border-[#FF5722]/30 rounded-md animate-pulse" />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-[10px] mb-6">
        <div className="relative w-full shrink-0 sm:flex-1 sm:shrink h-[42px] flex items-center px-[13px] border border-line-subtle rounded-[7px] bg-surface-1">
          <div className="h-3.5 w-3.5 shrink-0 rounded bg-surface-card animate-pulse" />
          <div className="ms-2.5 h-3 w-44 max-w-full bg-surface-card rounded animate-pulse" />
        </div>
        <div className="flex items-center gap-[7px] w-full sm:w-auto">
          <div className="h-[42px] flex-1 min-w-0 sm:flex-none sm:w-[115px] rounded-lg bg-surface-1 border border-line-subtle animate-pulse" />
          <div className="h-[42px] flex-1 min-w-0 sm:flex-none sm:w-[180px] rounded-lg bg-surface-1 border border-line-subtle animate-pulse" />
        </div>
      </div>

      <div className="w-full">
        <div className="hidden gap-4 grid-cols-[2fr_1fr_1fr_1fr_100px_60px] border-b border-foreground/[0.06] px-5 pb-3 md:grid items-center">
          <div className="h-2.5 w-20 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse ms-auto" />
        </div>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
          {Array.from({ length: rows }).map((_, index) => (
            <div
              key={index}
              className="flex flex-col gap-3 px-4 py-4 sm:px-5 md:grid md:grid-cols-[2fr_1fr_1fr_1fr_100px_60px] md:gap-4 md:items-center"
            >
              <div className="flex items-start justify-between gap-3 md:contents">
                <div className="h-4 w-28 bg-surface-strong rounded animate-pulse" />
                <div className="flex shrink-0 items-center gap-1.5 md:hidden">
                  <div className="h-4 w-14 rounded bg-surface-strong animate-pulse" />
                  <div className="h-7 w-7 rounded-md bg-surface-card animate-pulse" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 md:contents">
                <div className="space-y-1">
                  <div className="h-2 w-10 rounded bg-surface-card animate-pulse md:hidden" />
                  <div className="h-3.5 w-14 bg-surface-strong rounded animate-pulse" />
                </div>
                <div className="space-y-1">
                  <div className="h-2 w-8 rounded bg-surface-card animate-pulse md:hidden" />
                  <div className="h-3.5 w-10 bg-surface-strong rounded animate-pulse" />
                </div>
                <div className="space-y-1">
                  <div className="h-2 w-10 rounded bg-surface-card animate-pulse md:hidden" />
                  <div className="h-3.5 w-16 bg-surface-strong rounded animate-pulse" />
                </div>
              </div>

              <div className="hidden md:flex items-center">
                <div className="h-5 w-16 rounded-full bg-surface border border-foreground/[0.04] animate-pulse" />
              </div>

              <div className="hidden md:flex items-center justify-end">
                <div className="w-7 h-7 rounded-md bg-foreground/[0.02] border border-foreground/[0.04] animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-foreground/[0.06] pt-5">
        <div className="h-3 w-32 bg-surface-card rounded animate-pulse" />
        <div className="flex items-center gap-1">
          <div className="w-8 h-8 rounded-md bg-surface-2 border border-foreground/[0.07] animate-pulse" />
          <div className="h-3 w-12 bg-surface-card rounded mx-2 animate-pulse" />
          <div className="w-8 h-8 rounded-md bg-surface-2 border border-foreground/[0.07] animate-pulse" />
        </div>
      </div>
    </div>
  );
}

export default AdminStoreCouponsSkeleton;
