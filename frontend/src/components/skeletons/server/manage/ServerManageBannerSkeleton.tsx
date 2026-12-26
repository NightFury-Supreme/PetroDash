import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

export function ServerManageBannerSkeleton() {
  return (
    <div className="space-y-6">
      <header>
        <SkeletonStrong className="h-8 w-44" />
        <Skeleton className="mt-2 h-4 w-72 max-w-full" />
      </header>

      <section className="flex flex-col gap-4 border-b border-foreground/[0.06] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <SkeletonStrong className="h-6 w-48" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3.5 w-16" />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <SkeletonStrong className="h-8 w-20 rounded-md" />
          <Skeleton className="h-8 w-20 rounded-md border border-foreground/[0.06]" />
          <Skeleton className="h-8 w-18 rounded-md border border-foreground/[0.06]" />
          <Skeleton className="h-8 w-16 rounded-md border border-foreground/[0.06]" />
        </div>
      </section>
    </div>
  );
}

export default ServerManageBannerSkeleton;
