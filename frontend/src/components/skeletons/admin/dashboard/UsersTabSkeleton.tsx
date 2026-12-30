import React from 'react';
import { DashboardMetricsSkeleton } from './DashboardMetricsSkeleton';

export function UsersTabSkeleton() {
  return (
    <div className="space-y-6">
      <DashboardMetricsSkeleton count={4} />

      <section className="flex flex-col p-4 sm:p-6 border-b border-foreground/[0.06]">
        <div className="mb-4">
          <div className="h-[10px] w-28 max-w-full bg-surface-card rounded animate-pulse mb-1.5" />
          <div className="h-5 w-32 max-w-full bg-surface-strong rounded animate-pulse mb-1" />
          <div className="h-3 w-60 max-w-full bg-surface-card rounded animate-pulse" />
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
    </div>
  );
}

export default UsersTabSkeleton;
