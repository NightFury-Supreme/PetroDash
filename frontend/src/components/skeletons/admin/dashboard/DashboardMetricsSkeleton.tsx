import React from 'react';

export function DashboardMetricsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <section className="grid grid-cols-2 border-y border-foreground/[0.06] lg:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="flex flex-col min-w-0 px-3.5 py-3.5 sm:px-6 sm:py-5 border-b border-foreground/[0.06] odd:border-e [&:nth-last-child(-n+2)]:border-b-0 lg:border-b-0 lg:border-e lg:last:border-e-0">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="w-[14px] h-[14px] shrink-0 bg-surface-card rounded animate-pulse" />
            <div className="w-16 sm:w-20 h-3 bg-surface-card rounded animate-pulse" />
          </div>
          <div className="mt-2.5 sm:mt-3 flex items-baseline gap-1.5">
            <div className="w-14 sm:w-16 h-6 sm:h-7 bg-surface-strong rounded animate-pulse" />
          </div>
          <div className="mt-1.5 sm:mt-2 flex items-center gap-2">
            <div className="w-10 sm:w-12 h-3 bg-surface-card rounded animate-pulse" />
            <div className="w-12 sm:w-16 h-3 bg-surface-card rounded animate-pulse" />
          </div>
        </div>
      ))}
    </section>
  );
}

export default DashboardMetricsSkeleton;
