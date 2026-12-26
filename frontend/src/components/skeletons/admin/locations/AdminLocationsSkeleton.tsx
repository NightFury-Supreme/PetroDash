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
      <div className="flex flex-col space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <SkeletonStrong className="h-7 w-36" />
            <Skeleton className="h-4 w-64 max-w-full mt-2" />
          </div>
          <Skeleton className="h-8 w-28 bg-surface border border-foreground/[0.06] rounded-md" />
        </div>

        <section className="mt-[25px]">
          <Skeleton className="h-[42px] w-full rounded-md bg-surface-2 border border-foreground/[0.06]" />
        </section>

        <div className="w-full">
          <div className={`hidden gap-4 lg:grid ${cols} border-b border-foreground/[0.06] px-5 pb-3 items-center`}>
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="h-2.5 w-16" />
            {isHourly && <Skeleton className="h-2.5 w-16" />}
            <Skeleton className="h-2.5 w-12" />
            <Skeleton className="h-2.5 w-12 ms-auto" />
          </div>

          <div className="divide-y divide-foreground/[0.06]">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className={`grid grid-cols-1 gap-4 px-5 py-5 ${cols} lg:items-center`}
              >
                <div className="flex items-center gap-3">
                  <Skeleton className="w-7 h-7 rounded-full bg-surface border border-foreground/[0.06] shrink-0" />
                  <div className="flex flex-col gap-1.5">
                    <SkeletonStrong className="h-4 w-32" />
                    <Skeleton className="h-3 w-48 max-w-full" />
                  </div>
                </div>

                <div className="hidden lg:block">
                  <SkeletonStrong className="h-4 w-16" />
                </div>

                {isHourly && (
                  <div className="hidden lg:block">
                    <SkeletonStrong className="h-4 w-16" />
                  </div>
                )}

                <div className="hidden lg:block">
                  <SkeletonStrong className="h-4 w-12" />
                </div>

                <div className="hidden lg:flex justify-end gap-1.5">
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
