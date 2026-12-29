import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

export function ServerManageBannerSkeleton() {
  return (
    <div className="space-y-6">
      <header>
        <SkeletonStrong className="h-8 w-44" />
        <Skeleton className="mt-2 h-4 w-72 max-w-full" />
      </header>

      <section className="flex flex-col gap-4 border-b border-foreground/[0.06] pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <SkeletonStrong className="h-6 w-48" />
            <Skeleton className="h-4 w-16" />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3.5 w-20" />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Skeleton className="h-8 w-28 rounded-md border border-foreground/[0.08]" />
          <Skeleton className="h-8 w-16 rounded-md border border-foreground/[0.08]" />
          <Skeleton className="h-8 w-20 rounded-md border border-foreground/[0.08]" />
          <Skeleton className="h-8 w-16 rounded-md border border-foreground/[0.08]" />
          <Skeleton className="h-8 w-14 rounded-md border border-foreground/[0.08]" />
        </div>
      </section>
    </div>
  );
}

export default ServerManageBannerSkeleton;
