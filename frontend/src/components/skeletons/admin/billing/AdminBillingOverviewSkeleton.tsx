import React from 'react';
import { Skeleton, SkeletonStrong, SkeletonMetricStrip } from '@/components/skeletons/primitives';

export function AdminBillingOverviewSkeleton() {
  return (
    <div className="space-y-6 animate-in fade-in duration-200" aria-busy="true" aria-live="polite">
      <div>
        <SkeletonStrong className="h-6 w-40" />
        <Skeleton className="mt-2 h-4 w-72 max-w-full" />
      </div>

      <SkeletonMetricStrip count={4} colsClass="grid-cols-2 lg:grid-cols-4" withBottomRow={false} />

      <section className="grid grid-cols-1 divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:grid-cols-2 md:divide-y-0 md:[&>*:not(:first-child)]:border-s md:[&>*:not(:first-child)]:border-foreground/[0.06]">
        {Array.from({ length: 2 }).map((_, index) => (
          <div key={index} className="space-y-3 px-4 py-4 sm:px-6 sm:py-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Skeleton className="h-5 w-5 shrink-0" />
                <div className="space-y-1.5">
                  <SkeletonStrong className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
              {index === 0 && <SkeletonStrong className="h-5 w-5 rounded-full" />}
            </div>

            <div className="space-y-1.5 pt-1">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </div>

            <div className="space-y-2 pt-2">
              {Array.from({ length: 3 }).map((__, featIndex) => (
                <div key={featIndex} className="flex items-center gap-2">
                  <Skeleton className="h-1.5 w-1.5 rounded-full shrink-0" />
                  <Skeleton className="h-3 w-48 max-w-full" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

export default AdminBillingOverviewSkeleton;
