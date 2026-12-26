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
      <div className="mb-5 flex items-end justify-between pt-7 px-5">
        <div className="space-y-2">
          <Skeleton className="w-20 h-5" />
          <Skeleton className="w-32 h-3" />
        </div>
      </div>

      <div className="w-full">
        <div className={`hidden gap-4 ${gridCols} border-b border-foreground/[0.06] px-5 pb-3 xl:grid`}>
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
              className={`flex flex-col gap-4 px-5 py-5 xl:grid ${gridCols} xl:items-center`}
            >
              <div className="min-w-0 space-y-1">
                <SkeletonStrong className="w-32 h-4 mb-1" />
                <div className="flex items-center gap-2">
                  <Skeleton className="w-24 h-2.5" />
                  {effectiveMode === 'hourly' && <Skeleton className="w-14 h-2.5" />}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <SkeletonStrong className="w-4 h-3 rounded-sm" />
                <SkeletonStrong className="w-20 h-4" />
              </div>
              <div className="flex items-center gap-2">
                <SkeletonStrong className="w-5 h-5" />
                <SkeletonStrong className="w-24 h-4" />
              </div>
              <div>
                <SkeletonStrong className="w-16 h-5" />
              </div>
              {displayRenewal && (
                <div>
                  <Skeleton className="w-16 h-5 rounded-full" />
                </div>
              )}
              <div>
                <SkeletonStrong className="w-12 h-4" />
              </div>
              <div>
                <SkeletonStrong className="w-16 h-4" />
              </div>
              <div>
                <SkeletonStrong className="w-16 h-4" />
              </div>
              <div className="flex items-center gap-1.5 justify-end">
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
