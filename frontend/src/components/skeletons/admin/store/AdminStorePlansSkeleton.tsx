'use client';

import React from 'react';

export interface AdminStorePlansSkeletonProps {
  rows?: number;
}

export function AdminStorePlansSkeleton({ rows = 4 }: AdminStorePlansSkeletonProps) {
  return (
    <div className="space-y-5 sm:space-y-8 animate-in fade-in duration-300" aria-busy="true" aria-live="polite">
      <div className="mb-4 sm:mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="h-6 w-24 bg-surface-strong rounded animate-pulse" />
          <div className="h-3.5 w-60 max-w-full bg-surface-card rounded animate-pulse mt-0.5" />
        </div>
        <div className="flex items-center self-start sm:self-auto shrink-0">
          <div className="h-8 w-32 bg-[#FF5722]/20 border border-[#FF5722]/30 rounded-md animate-pulse" />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-[10px] mb-6">
        <div className="relative w-full shrink-0 sm:flex-1 sm:shrink h-[42px] flex items-center px-[13px] border border-line-subtle rounded-[7px] bg-surface-1">
          <div className="h-3.5 w-3.5 shrink-0 rounded bg-surface-card animate-pulse" />
          <div className="ms-2.5 h-3 w-48 max-w-full bg-surface-card rounded animate-pulse" />
        </div>
        <div className="flex items-center gap-[7px] w-full sm:w-auto">
          <div className="h-[42px] flex-1 min-w-0 sm:flex-none sm:w-[115px] rounded-lg bg-surface-1 border border-line-subtle px-3 flex items-center justify-between animate-pulse">
            <div className="h-3 w-14 rounded bg-surface-card" />
            <div className="h-3.5 w-3.5 rounded bg-surface-card" />
          </div>
          <div className="h-[42px] flex-1 min-w-0 sm:flex-none sm:w-[180px] rounded-lg bg-surface-1 border border-line-subtle px-3 flex items-center justify-between animate-pulse">
            <div className="h-3 w-20 rounded bg-surface-card" />
            <div className="h-3.5 w-3.5 rounded bg-surface-card" />
          </div>
        </div>
      </div>

      <div className="w-full">
        <div className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
          {Array.from({ length: rows }).map((_, index) => (
            <article key={index} className="flex flex-col gap-5 py-5 transition hover:bg-foreground/[0.015]">
              <div className="flex w-full flex-col gap-4 sm:gap-6 px-4 sm:px-5 xl:flex-row xl:items-center">
                <div className="flex min-w-0 items-center gap-3 xl:w-[210px] xl:shrink-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-foreground/[0.06] bg-surface animate-pulse" />
                  <div className="min-w-0 flex flex-col gap-1.5">
                    <div className="h-4 w-28 bg-surface-strong rounded animate-pulse" />
                    <div className="h-3 w-20 bg-surface-card rounded animate-pulse mt-0.5" />
                  </div>
                </div>

                <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-4 xl:min-w-0">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <div className="h-8 w-8 shrink-0 rounded-full bg-surface border border-foreground/[0.06] animate-pulse" />
                      <div className="min-w-0 flex flex-col gap-1.5">
                        <div className="h-2 w-10 bg-surface-card rounded animate-pulse" />
                        <div className="h-3 w-14 bg-surface-strong rounded animate-pulse mt-0.5" />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 sm:gap-6 border-t border-foreground/[0.06] pt-5 sm:justify-end xl:border-s xl:border-t-0 xl:ps-7 xl:pt-0">
                  <div className="text-start flex flex-col gap-1.5">
                    <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
                    <div className="flex items-baseline gap-1 mt-1">
                      <div className="h-3 w-4 bg-surface-card rounded animate-pulse" />
                      <div className="h-5 w-16 bg-surface-strong rounded animate-pulse" />
                      <div className="h-3 w-8 bg-surface-card rounded animate-pulse" />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-7 h-7 rounded-md bg-foreground/[0.02] border border-foreground/[0.04] animate-pulse" />
                    <div className="w-7 h-7 rounded-md bg-foreground/[0.02] border border-foreground/[0.04] animate-pulse" />
                  </div>
                </div>
              </div>
            </article>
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

export default AdminStorePlansSkeleton;

