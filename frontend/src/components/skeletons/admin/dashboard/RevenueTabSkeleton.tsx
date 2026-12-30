import React from 'react';
import { DashboardMetricsSkeleton } from './DashboardMetricsSkeleton';

export function RevenueTabSkeleton() {
  return (
    <div className="space-y-6">
      <DashboardMetricsSkeleton count={4} />

      <section className="flex flex-col p-4 sm:p-6 border-b border-foreground/[0.06]">
        <div className="mb-4">
          <div className="h-[10px] w-20 max-w-full bg-surface-card rounded animate-pulse mb-1.5" />
          <div className="h-5 w-40 max-w-full bg-surface-strong rounded animate-pulse mb-1" />
          <div className="h-3 w-64 max-w-full bg-surface-card rounded animate-pulse" />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 sm:mt-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="w-2 h-2 bg-surface-strong rounded-full animate-pulse" />
              <div className="w-16 h-3 bg-surface-card rounded animate-pulse" />
            </div>
          ))}
        </div>
        <div className="h-[240px] sm:h-[330px] mt-4 w-full bg-surface-2 rounded-xl border border-foreground/[0.06] animate-pulse" />
      </section>

      <section className="flex flex-col p-4 sm:p-6 border-b border-foreground/[0.06]">
        <div className="mb-4">
          <div className="h-[10px] w-28 max-w-full bg-surface-card rounded animate-pulse mb-1.5" />
          <div className="h-5 w-36 max-w-full bg-surface-strong rounded animate-pulse mb-1" />
          <div className="h-3 w-72 max-w-full bg-surface-card rounded animate-pulse" />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 sm:mt-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="w-2 h-2 bg-surface-strong rounded-full animate-pulse" />
              <div className="w-20 h-3 bg-surface-card rounded animate-pulse" />
            </div>
          ))}
        </div>
        <div className="h-[240px] sm:h-[330px] mt-4 w-full bg-surface-2 rounded-xl border border-foreground/[0.06] animate-pulse" />
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 border-b border-foreground/[0.06] divide-y divide-foreground/[0.06] lg:divide-y-0">
        <div className="flex flex-col p-4 sm:p-6 lg:border-e lg:border-foreground/[0.06] lg:last:border-e-0">
          <div className="mb-4">
            <div className="h-[10px] w-28 max-w-full bg-surface-card rounded animate-pulse mb-1.5" />
            <div className="h-5 w-36 max-w-full bg-surface-strong rounded animate-pulse mb-1" />
            <div className="h-3 w-56 max-w-full bg-surface-card rounded animate-pulse" />
          </div>
          <div className="w-full">
            <div className="hidden sm:grid grid-cols-[1.4fr_.8fr_.9fr_.5fr] gap-2 items-center border-b border-foreground/[0.06] pb-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className={`h-3 w-14 bg-surface-card rounded animate-pulse ${i === 3 ? 'ms-auto' : ''}`} />
              ))}
            </div>
            <div className="flex flex-col divide-y divide-foreground/[0.06] border-t border-foreground/[0.06] sm:border-t-0">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-start justify-between gap-3 py-3 sm:grid sm:grid-cols-[1.4fr_.8fr_.9fr_.5fr] sm:gap-2 sm:items-center">
                  <div className="space-y-1.5 sm:contents">
                    <div className="h-3.5 w-24 bg-surface-strong rounded animate-pulse" />
                    <div className="h-3 w-14 bg-surface-card rounded animate-pulse" />
                  </div>
                  <div className="space-y-1.5 sm:contents">
                    <div className="h-3.5 w-16 bg-surface-card rounded animate-pulse ms-auto sm:ms-0" />
                    <div className="h-3 w-8 bg-surface-strong rounded animate-pulse ms-auto" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col p-4 sm:p-6 lg:border-e lg:border-foreground/[0.06] lg:last:border-e-0">
          <div className="mb-4">
            <div className="h-[10px] w-28 max-w-full bg-surface-card rounded animate-pulse mb-1.5" />
            <div className="h-5 w-36 max-w-full bg-surface-strong rounded animate-pulse mb-1" />
            <div className="h-3 w-56 max-w-full bg-surface-card rounded animate-pulse" />
          </div>
          <div className="h-[210px] sm:h-[250px] mt-4 w-full bg-surface-2 rounded-xl border border-foreground/[0.06] animate-pulse" />
        </div>
      </section>
    </div>
  );
}

export default RevenueTabSkeleton;
