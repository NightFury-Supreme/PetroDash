import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

export function ServerPowerBarSkeleton() {
  return (
    <section className="grid grid-cols-1 border-b border-foreground/[0.06] divide-y divide-foreground/[0.06] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3 xl:grid-cols-6">
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-2 p-4 sm:border-e sm:border-foreground/[0.06] xl:last:border-e-0"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-3 w-3 shrink-0" />
              <Skeleton className="h-2.5 w-14" />
            </div>
            <SkeletonStrong className="h-6 w-20" />
            <Skeleton className="h-3 w-16" />
          </div>
          {index < 4 && (
            <Skeleton className="h-10 w-16 shrink-0 rounded-md opacity-70" />
          )}
        </div>
      ))}
    </section>
  );
}

export default ServerPowerBarSkeleton;
