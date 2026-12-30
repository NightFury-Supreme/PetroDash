import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

const CELL_BORDER_CLASSES = [
  'border-b border-e lg:border-b lg:border-e xl:border-b-0 xl:border-e',
  'border-b border-e-0 lg:border-b lg:border-e xl:border-b-0 xl:border-e',
  'border-b border-e lg:border-b lg:border-e-0 xl:border-b-0 xl:border-e',
  'border-b border-e-0 lg:border-b-0 lg:border-e xl:border-b-0 xl:border-e',
  'border-b-0 border-e lg:border-b-0 lg:border-e xl:border-b-0 xl:border-e',
  'border-b-0 border-e-0 lg:border-b-0 lg:border-e-0 xl:border-b-0 xl:border-e-0',
] as const;

export function ServerPowerBarSkeleton() {
  return (
    <section className="grid grid-cols-2 border-b border-foreground/[0.06] lg:grid-cols-3 xl:grid-cols-6">
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className={`flex min-w-0 items-center justify-between gap-2 border-foreground/[0.06] p-3 sm:p-4 ${CELL_BORDER_CLASSES[index]}`}
        >
          <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2">
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-3 w-3 shrink-0" />
              <Skeleton className="h-2.5 w-14 max-w-full" />
            </div>
            <SkeletonStrong className="h-5 sm:h-6 w-20 max-w-full" />
            {index < 5 && <Skeleton className="h-3 w-16 max-w-full" />}
          </div>
          {index < 4 && (
            <div className="hidden shrink-0 sm:block">
              <Skeleton className="h-10 w-16 rounded-md opacity-70" />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

export default ServerPowerBarSkeleton;
