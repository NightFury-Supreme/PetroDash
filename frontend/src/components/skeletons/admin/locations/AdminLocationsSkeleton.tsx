'use client';

import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

interface AdminLocationsSkeletonProps {
  isHourly?: boolean;
}

export default function AdminLocationsSkeleton({ isHourly = false }: AdminLocationsSkeletonProps) {
  const cols = isHourly
    ? 'lg:grid-cols-[2fr_120px_110px_80px_100px]'
    : 'lg:grid-cols-[2fr_120px_80px_100px]';

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans" aria-busy="true" aria-live="polite">
      <div className="flex flex-col space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4">
          <div className="flex flex-col gap-1.5">
            <SkeletonStrong className="h-7 w-36" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
          <Skeleton className="h-8 w-28 self-start sm:self-auto shrink-0 bg-surface border border-foreground/[0.06] rounded-md" />
        </div>

        <section>
          <Skeleton className="h-[42px] w-full rounded-[7px] bg-surface-2 border border-foreground/[0.06]" />
        </section>

        <div className="w-full">
          <div className={`hidden gap-4 lg:grid ${cols} border-b border-foreground/[0.06] px-5 pb-3 items-center`}>
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="h-2.5 w-16" />
            {isHourly && <Skeleton className="h-2.5 w-16" />}
            <Skeleton className="h-2.5 w-12" />
            <Skeleton className="h-2.5 w-12 ms-auto" />
          </div>

          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className={`flex flex-col gap-3 px-4 py-4 sm:px-5 lg:grid ${cols} lg:gap-4 lg:py-5 lg:items-center`}
              >
                <div className="flex items-start justify-between gap-3 lg:block lg:min-w-0">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Skeleton className="w-6 h-6 rounded bg-surface border border-foreground/[0.06] shrink-0" />
                    <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                      <SkeletonStrong className="h-4 w-32" />
                      <Skeleton className="h-3 w-48 max-w-full" />
                    </div>
                  </div>

                  <div className="flex gap-2 shrink-0 lg:hidden">
                    <Skeleton className="w-7 h-7 bg-foreground/[0.02] border border-foreground/[0.04]" />
                    <Skeleton className="w-7 h-7 bg-surface" />
                  </div>
                </div>

                <div className={`ps-9 grid ${isHourly ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} gap-x-4 gap-y-2.5 lg:contents`}>
                  <div className="min-w-0 space-y-1 lg:space-y-0">
                    <Skeleton className="h-2.5 w-16 lg:hidden" />
                    <SkeletonStrong className="h-3.5 w-14" />
                  </div>

                  {isHourly && (
                    <div className="min-w-0 space-y-1 lg:space-y-0">
                      <Skeleton className="h-2.5 w-14 lg:hidden" />
                      <SkeletonStrong className="h-3.5 w-16" />
                    </div>
                  )}

                  <div className="min-w-0 space-y-1 lg:space-y-0">
                    <Skeleton className="h-2.5 w-12 lg:hidden" />
                    <div className="flex items-center gap-1.5">
                      <Skeleton className="h-3.5 w-3.5 shrink-0" />
                      <SkeletonStrong className="h-3.5 w-6" />
                    </div>
                  </div>
                </div>

                <div className="hidden lg:flex justify-end gap-2">
                  <Skeleton className="w-7 h-7 bg-foreground/[0.02] border border-foreground/[0.04]" />
                  <Skeleton className="w-7 h-7 bg-surface" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
