import React from 'react';
import { Skeleton, SkeletonStrong, SkeletonMetricStrip } from '@/components/skeletons/primitives';

interface CreditTopUpSkeletonProps {
  presets?: number;
  rows?: number;
}

export function CreditTopUpSkeleton({ presets = 5, rows = 4 }: CreditTopUpSkeletonProps) {
  return (
    <div className="w-full space-y-10 bg-background text-foreground" aria-busy="true" aria-live="polite">
      <SkeletonMetricStrip count={3} colsClass="sm:grid-cols-3" />

      <section>
        <div>
          <SkeletonStrong className="h-6 w-40" />
          <Skeleton className="mt-2 h-3.5 w-72 max-w-full" />
        </div>

        <div className="mt-5 grid grid-cols-2 border-t border-foreground/[0.06] sm:grid-cols-3 lg:grid-cols-5 lg:border-b lg:divide-x lg:divide-foreground/[0.06]">
          {Array.from({ length: presets }).map((_, index) => (
            <div
              key={index}
              className="flex flex-col justify-between border-b border-e border-foreground/[0.06] px-6 py-5 last:border-e-0 lg:border-b-0 lg:border-e-0"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <SkeletonStrong className="h-6 w-20" />
                <Skeleton className="h-4 w-4 rounded-full" />
              </div>
              <Skeleton className="mt-3 h-3.5 w-24" />
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-4 border-b border-foreground/[0.06] px-6 py-4 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Skeleton className="h-8 w-8 shrink-0 rounded-md" />
            <div className="min-w-0 space-y-1.5">
              <SkeletonStrong className="h-4 w-36" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-foreground/[0.06] pt-4 md:justify-end md:border-s md:border-t-0 md:ps-7 md:pt-0">
            <Skeleton className="h-9 w-36 rounded-md border border-foreground/[0.06] bg-surface-2" />
            <SkeletonStrong className="h-9 w-28 rounded-md" />
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4">
          <SkeletonStrong className="h-6 w-44" />
          <Skeleton className="mt-2 h-3.5 w-64 max-w-full" />
        </div>

        <div className="w-full">
          <div className="hidden grid-cols-[2fr_1.2fr_1fr_1fr] gap-4 border-b border-foreground/[0.06] px-5 pb-3 md:grid">
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="h-2.5 w-14" />
            <Skeleton className="h-2.5 w-14 ms-auto" />
            <Skeleton className="h-2.5 w-16 ms-auto" />
          </div>

          <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
            {Array.from({ length: rows }).map((_, index) => (
              <div
                key={index}
                className="grid grid-cols-1 gap-3 px-5 py-4 md:grid-cols-[2fr_1.2fr_1fr_1fr] md:items-center"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Skeleton className="h-3.5 w-3.5 shrink-0 rounded-full" />
                  <SkeletonStrong className="h-3.5 w-44 max-w-full" />
                </div>
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-3 w-20 md:ms-auto" />
                <Skeleton className="h-3 w-20 md:ms-auto" />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default CreditTopUpSkeleton;
