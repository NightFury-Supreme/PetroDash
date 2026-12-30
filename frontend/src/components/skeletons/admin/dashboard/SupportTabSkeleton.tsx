import React from 'react';
import { DashboardMetricsSkeleton } from './DashboardMetricsSkeleton';

export function SupportTabSkeleton() {
  return (
    <div className="space-y-6">
      <DashboardMetricsSkeleton count={4} />

      <section className="flex flex-col p-4 sm:p-6 border-b border-foreground/[0.06]">
        <div className="mb-4">
          <div className="h-[10px] w-32 max-w-full bg-surface-card rounded animate-pulse mb-1.5" />
          <div className="h-5 w-36 max-w-full bg-surface-strong rounded animate-pulse mb-1" />
          <div className="h-3 w-64 max-w-full bg-surface-card rounded animate-pulse" />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 sm:mt-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="w-2 h-2 bg-surface-strong rounded-full animate-pulse" />
              <div className="w-16 h-3 bg-surface-card rounded animate-pulse" />
            </div>
          ))}
        </div>
        <div className="h-[240px] sm:h-[330px] mt-4 w-full bg-surface-2 rounded-xl border border-foreground/[0.06] animate-pulse" />
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 border-b border-foreground/[0.06] divide-y divide-foreground/[0.06] lg:divide-y-0">
        <div className="flex flex-col p-4 sm:p-6 lg:border-e lg:border-foreground/[0.06] lg:last:border-e-0">
          <div className="mb-4">
            <div className="h-[10px] w-32 max-w-full bg-surface-card rounded animate-pulse mb-1.5" />
            <div className="h-5 w-40 max-w-full bg-surface-strong rounded animate-pulse mb-1" />
            <div className="h-3 w-48 max-w-full bg-surface-card rounded animate-pulse" />
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-6 sm:gap-8 mt-4">
            <div className="relative h-36 w-36 sm:h-40 sm:w-40 shrink-0 flex items-center justify-center">
              <div className="w-full h-full rounded-full border-8 border-foreground/[0.06] bg-transparent animate-pulse" />
            </div>
            <div className="flex w-full flex-col gap-3 sm:gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex justify-between items-center text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-surface-strong animate-pulse" />
                    <div className="w-16 h-3 bg-surface-card rounded animate-pulse" />
                  </div>
                  <div className="w-8 h-3.5 bg-surface-strong rounded animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col p-4 sm:p-6 lg:border-e lg:border-foreground/[0.06] lg:last:border-e-0">
          <div className="mb-4">
            <div className="h-[10px] w-36 max-w-full bg-surface-card rounded animate-pulse mb-1.5" />
            <div className="h-5 w-48 max-w-full bg-surface-strong rounded animate-pulse mb-1" />
            <div className="h-3 w-52 max-w-full bg-surface-card rounded animate-pulse" />
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4 mb-2 sm:flex sm:gap-12">
            <div className="flex flex-col gap-1.5">
              <div className="h-[10px] w-24 max-w-full bg-surface-card rounded animate-pulse" />
              <div className="h-7 sm:h-8 w-16 bg-surface-strong rounded animate-pulse" />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="h-[10px] w-24 max-w-full bg-surface-card rounded animate-pulse" />
              <div className="h-7 sm:h-8 w-16 bg-surface-strong rounded animate-pulse" />
            </div>
          </div>
          <div className="h-[170px] sm:h-[190px] mt-4 w-full bg-surface-2 rounded-xl border border-foreground/[0.06] animate-pulse" />
        </div>
      </section>
    </div>
  );
}

export default SupportTabSkeleton;
