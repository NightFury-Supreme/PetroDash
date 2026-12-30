import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

export function AdminLegalTabSkeleton() {
  return (
    <div className="space-y-6 animate-in fade-in duration-200" aria-busy="true">
      <section>
        <div className="mb-5">
          <SkeletonStrong className="h-6 w-36" />
          <Skeleton className="mt-2 h-4 w-80 max-w-full" />
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          {[0, 1].map((row) => (
            <div key={row} className="px-4 sm:px-5 py-4">
              <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-4">
                <div className="flex min-w-0 items-start justify-between gap-3 md:flex-1">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center">
                      <Skeleton className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <SkeletonStrong className="h-4 w-32 max-w-full" />
                        <Skeleton className="h-3 w-12" />
                      </div>
                      <Skeleton className="h-3.5 w-60 sm:w-72 max-w-full" />
                      <Skeleton className="h-3 w-40 max-w-full" />
                    </div>
                  </div>
                  <Skeleton className="h-8 w-14 shrink-0 rounded-lg md:hidden" />
                </div>
                <div className="hidden md:flex shrink-0 items-center justify-end">
                  <Skeleton className="h-9 w-[66px] rounded-lg" />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 px-4 sm:px-5 space-y-1.5">
          <Skeleton className="h-3 w-full max-w-xl" />
          <Skeleton className="h-3 w-80 max-w-full" />
        </div>
      </section>
    </div>
  );
}

export default AdminLegalTabSkeleton;
