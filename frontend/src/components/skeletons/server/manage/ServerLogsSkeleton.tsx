import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';
import { ActivityLogSkeleton } from '@/components/skeletons/profile';

export function ServerLogsSkeleton() {
  return (
    <div className="w-full space-y-4 font-sans">
      <div className="flex items-center justify-between gap-2 px-4 sm:px-5">
        <SkeletonStrong className="h-5 w-24" />
        <Skeleton className="h-7 w-7 rounded-lg border border-foreground/[0.06]" />
      </div>

      <div className="w-full">
        <div className="hidden md:grid grid-cols-[2fr_1.5fr_110px_140px_96px_44px] gap-4 border-b border-foreground/[0.06] px-4 sm:px-5 pb-3">
          <Skeleton className="h-2.5 w-14" />
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-2.5 w-14" />
          <Skeleton className="h-2.5 w-12" />
          <Skeleton className="h-2.5 w-16" />
          <span />
        </div>
        <ActivityLogSkeleton showHeader={false} />
      </div>
    </div>
  );
}

export default ServerLogsSkeleton;
