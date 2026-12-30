import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

interface ServerFilesSkeletonProps {
  rows?: number;
  showToolbar?: boolean;
  showHeader?: boolean;
}

const GRID_COLS = 'md:grid-cols-[minmax(0,2.2fr)_116px_132px_96px_44px]';

export function ServerFilesSkeleton({
  rows = 8,
  showToolbar = true,
  showHeader = true,
}: ServerFilesSkeletonProps) {
  return (
    <div className="w-full font-sans" aria-busy="true" aria-live="polite">
      {showToolbar && (
        <div className="px-3 sm:px-4 pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Skeleton className="h-9 w-9 shrink-0 rounded-lg border border-foreground/[0.08]" />
              <Skeleton className="h-9 min-w-0 flex-1 rounded-lg border border-foreground/[0.08] bg-surface-2" />
            </div>
            <div className="flex items-center justify-end gap-2 sm:justify-start">
              <SkeletonStrong className="h-9 w-24 shrink-0 rounded-lg" />
              <Skeleton className="h-9 w-12 shrink-0 rounded-lg border border-foreground/[0.08]" />
            </div>
          </div>
        </div>
      )}

      {showHeader && (
        <div className={`hidden md:grid ${GRID_COLS} gap-4 border-b border-foreground/[0.06] px-3 sm:px-4 pb-2.5`}>
          <Skeleton className="h-2.5 w-14" />
          <Skeleton className="h-2.5 w-16" />
          <Skeleton className="h-2.5 w-12" />
          <Skeleton className="h-2.5 w-10 ms-auto" />
          <span />
        </div>
      )}

      <div className={showHeader ? 'divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:divide-y-0 md:border-y-0 md:space-y-0.5 md:pt-1' : 'divide-y divide-foreground/[0.06] md:divide-y-0 md:space-y-0.5'}>
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className={`flex flex-col gap-1.5 px-3 sm:px-4 py-3 md:grid md:gap-4 md:py-2.5 md:items-center ${GRID_COLS}`}
          >
            <div className="flex min-w-0 items-center justify-between gap-2 md:contents">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <Skeleton className="h-4 w-4 shrink-0" />
                <SkeletonStrong className={`h-3.5 ${index % 2 === 0 ? 'w-36' : 'w-48'} max-w-full`} />
              </div>
              <Skeleton className="h-6 w-6 shrink-0 rounded-md md:hidden" />
            </div>
            <div className="flex items-center gap-2 ps-[26px] md:hidden">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="h-2.5 w-12" />
            </div>
            <Skeleton className="hidden h-3 w-20 md:block" />
            <Skeleton className="hidden h-3 w-16 md:block" />
            <Skeleton className="hidden h-3 w-14 ms-auto md:block" />
            <div className="hidden justify-end md:flex">
              <Skeleton className="h-6 w-6 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ServerFilesSkeleton;
