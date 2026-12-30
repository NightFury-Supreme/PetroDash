import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

export function ServerConsoleSkeleton() {
  return (
    <div className="flex w-full flex-col space-y-3">
      <div className="h-[340px] sm:h-[460px] space-y-2.5 overflow-hidden rounded-lg border border-foreground/[0.08] bg-surface-2 p-3 sm:p-4">
        <SkeletonStrong className="h-3 w-64 max-w-full" />
        <Skeleton className="h-3 w-96 max-w-full" />
        <Skeleton className="h-3 w-80 max-w-full" />
        <SkeletonStrong className="h-3 w-52 max-w-full" />
        <Skeleton className="h-3 w-72 max-w-full" />
        <Skeleton className="h-3 w-44 max-w-full" />
        <Skeleton className="h-3 w-88 max-w-full" />
        <Skeleton className="h-3 w-60 max-w-full" />
      </div>

      <div className="flex gap-2">
        <Skeleton className="h-[42px] min-w-0 flex-1 rounded-lg border border-foreground/[0.06] bg-surface-2" />
        <SkeletonStrong className="h-[42px] w-24 shrink-0 rounded-lg" />
      </div>
    </div>
  );
}

export default ServerConsoleSkeleton;
