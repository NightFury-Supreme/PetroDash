import React from 'react';
import type { BillingMode } from '@/utils/billing';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

interface DashboardServersSkeletonProps {
  rows?: number;
  isHourly?: boolean;
  mode?: BillingMode | null;
  showRenewalCol?: boolean;
}

export function DashboardServersSkeleton({
  rows = 4,
  isHourly,
  mode,
  showRenewalCol,
}: DashboardServersSkeletonProps) {
  const effectiveMode: BillingMode | null =
    mode !== undefined ? mode : isHourly === true ? 'hourly' : isHourly === false ? 'classic' : null;
  const displayRenewal = showRenewalCol ?? effectiveMode === 'classic';
  const colCount = displayRenewal ? 9 : 8;
  const gridCols = displayRenewal
    ? 'xl:grid-cols-[1.5fr_0.9fr_0.9fr_155px_95px_72px_80px_80px_100px]'
    : 'xl:grid-cols-[1.5fr_1fr_1fr_100px_80px_80px_80px_100px]';

  return (
    <section>
      <div className="mb-4 flex items-end justify-between pt-5 sm:pt-7 px-4 sm:px-6">
        <div className="space-y-2">
          <Skeleton className="w-20 h-5" />
          <Skeleton className="w-32 h-3" />
        </div>
      </div>

      <div className="w-full">
        <div className={`hidden gap-4 ${gridCols} border-b border-foreground/[0.06] px-4 sm:px-6 pb-3 xl:grid`}>
          {Array.from({ length: colCount }).map((_, i) => (
            <div key={i} className={`flex items-center gap-1 ${i === colCount - 1 ? 'justify-end' : ''}`}>
              <Skeleton className="w-12 h-2.5" />
              {i < colCount - 1 && <Skeleton className="w-3 h-3" />}
            </div>
          ))}
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          {Array.from({ length: rows }).map((_, i) => (
            <div
              key={i}
              className={`flex flex-col gap-3 px-4 py-5 sm:px-6 xl:grid ${gridCols} xl:gap-4 xl:items-center`}
            >
              <div className="flex items-start justify-between gap-3 xl:block min-w-0">
                <div className="min-w-0 space-y-1.5">
                  <SkeletonStrong className="w-28 h-4" />
                  <div className="hidden xl:flex items-center gap-2">
                    <Skeleton className="w-24 h-2.5" />
                    {effectiveMode === 'hourly' && <Skeleton className="w-14 h-2.5" />}
                  </div>
                </div>
                <div className="shrink-0 xl:hidden">
                  <SkeletonStrong className="w-16 h-4" />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 xl:contents">
                <div className="flex items-center gap-1.5">
                  <SkeletonStrong className="w-4 h-3 rounded-[2px]" />
                  <SkeletonStrong className="w-16 h-3.5" />
                </div>
                <div className="flex items-center gap-1.5">
                  <SkeletonStrong className="w-4 h-4 rounded-sm" />
                  <SkeletonStrong className="w-16 h-3.5" />
                </div>
                <div className="hidden xl:block">
                  <SkeletonStrong className="w-16 h-5" />
                </div>
                {displayRenewal && (
                  <div className="basis-full xl:basis-auto">
                    <Skeleton className="w-24 h-3.5" />
                  </div>
                )}
              </div>
              <div className="grid grid-cols-3 gap-4 pt-1.5 xl:contents xl:pt-0">
                <div className="space-y-1">
                  <Skeleton className="w-8 h-2 xl:hidden" />
                  <SkeletonStrong className="w-11 h-3.5" />
                </div>
                <div className="space-y-1">
                  <Skeleton className="w-12 h-2 xl:hidden" />
                  <SkeletonStrong className="w-14 h-3.5" />
                </div>
                <div className="space-y-1">
                  <Skeleton className="w-8 h-2 xl:hidden" />
                  <SkeletonStrong className="w-14 h-3.5" />
                </div>
              </div>
              <div className="flex items-center justify-end gap-1.5 pt-1 xl:pt-0">
                <Skeleton className="w-7 h-7 bg-foreground/[0.02] border border-foreground/[0.04]" />
                <Skeleton className="w-7 h-7 bg-foreground/[0.02] border border-foreground/[0.04]" />
                <Skeleton className="w-7 h-7 bg-surface" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default DashboardServersSkeleton;
