import React from 'react';
import type { BillingMode } from '@/utils/billing';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

interface DashboardStatusSkeletonProps {
  isHourly?: boolean;
  mode?: BillingMode | null;
}

export function DashboardStatusSkeleton({ isHourly, mode }: DashboardStatusSkeletonProps) {
  const effectiveMode: BillingMode | null =
    mode !== undefined ? mode : isHourly === true ? 'hourly' : isHourly === false ? 'classic' : null;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-3 border-b border-foreground/[0.06] divide-y divide-foreground/[0.06] lg:divide-y-0">
      <div className="lg:col-span-2 lg:border-e lg:border-foreground/[0.06]">
        <div className="flex flex-col overflow-hidden p-4 sm:p-6 lg:h-[350px]">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-4 sm:mb-6 shrink-0">
            <div className="flex items-center gap-2">
              <Skeleton className="w-4 h-4 shrink-0" />
              <Skeleton className="w-24 h-4" />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Skeleton className="w-1.5 h-1.5 rounded-full" />
              <Skeleton className="w-20 h-3.5" />
            </div>
          </div>

          <div className="flex-1 overflow-y-hidden lg:pe-2">
            <div className="flex-1 space-y-4 sm:space-y-6 mt-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="mb-4 sm:mb-6 last:mb-0">
                  <div className="flex justify-between mb-2">
                    <Skeleton className="w-24 h-4" />
                    <Skeleton className="w-16 h-4" />
                  </div>
                  <Skeleton className="w-full h-5 sm:h-6 mb-2" />
                  <div className="flex justify-between items-center gap-2">
                    <Skeleton className="w-16 h-3 shrink-0" />
                    <div className="flex-1 min-w-[8px] h-[1px] bg-surface-card" />
                    <Skeleton className="w-20 h-3 shrink-0" />
                    <div className="flex-1 min-w-[8px] h-[1px] bg-surface-card" />
                    <Skeleton className="w-12 h-3 shrink-0" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-1">
        {effectiveMode === 'hourly' ? (
          <div className="flex flex-col justify-between p-4 sm:p-6 lg:h-[350px]">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-3.5 w-3.5 rounded-full" />
                  <SkeletonStrong className="h-4 w-28" />
                </div>
                <Skeleton className="h-3.5 w-16" />
              </div>
              <Skeleton className="mt-2 h-3 w-48 max-w-full" />

              <div className="mt-4 divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0 space-y-1.5">
                      <SkeletonStrong className="h-3 w-32" />
                      <Skeleton className="h-2.5 w-20" />
                    </div>
                    <SkeletonStrong className="h-3.5 w-12 shrink-0" />
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-foreground/[0.06] pt-3">
              <Skeleton className="h-3 w-28" />
              <SkeletonStrong className="h-3.5 w-16" />
            </div>
          </div>
        ) : effectiveMode === 'classic' ? (
          <div className="flex flex-col p-4 sm:p-6 lg:h-[350px]">
            <div className="flex justify-between items-center mb-4 sm:mb-6">
              <div className="flex items-center gap-2">
                <Skeleton className="w-4 h-4" />
                <Skeleton className="w-24 h-4" />
              </div>
            </div>

            <div className="flex-1">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="mb-4 sm:mb-6 last:mb-0">
                  <div className="flex justify-between mb-1.5 sm:mb-2">
                    <Skeleton className="w-16 h-3" />
                    <Skeleton className="w-12 h-3" />
                  </div>
                  <Skeleton className="w-full h-2 sm:h-3 rounded-[1px]" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col p-4 sm:p-6 lg:h-[350px]">
            <div className="flex items-center gap-2 mb-6">
              <Skeleton className="w-4 h-4" />
              <Skeleton className="w-24 h-4" />
            </div>
            <div className="space-y-4 flex-1">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <SkeletonStrong className="h-3.5 w-28" />
                  <Skeleton className="h-3 w-44 max-w-full" />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default DashboardStatusSkeleton;
