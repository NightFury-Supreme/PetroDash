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
    <div className="w-full font-sans">
      {showToolbar && (
        <div className="mb-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Skeleton className="h-7 w-44 rounded-md border border-foreground/[0.06]" />
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-8 w-24 rounded-md border border-foreground/[0.06]" />
              <Skeleton className="h-8 w-24 rounded-md border border-foreground/[0.06]" />
              <SkeletonStrong className="h-8 w-24 rounded-md" />
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Skeleton className="h-9 flex-1 rounded-md border border-foreground/[0.06] bg-surface-2" />
            <Skeleton className="h-9 w-full rounded-md border border-foreground/[0.06] bg-surface-2 sm:w-36" />
          </div>
        </div>
      )}

      {showHeader && (
        <div className={`hidden md:grid ${GRID_COLS} gap-4 border-b border-foreground/[0.06] px-4 pb-2.5`}>
          <Skeleton className="h-2.5 w-14" />
          <Skeleton className="h-2.5 w-16" />
          <Skeleton className="h-2.5 w-12" />
          <Skeleton className="h-2.5 w-10 ms-auto" />
          <span />
        </div>
      )}

      <div className="space-y-0.5 pt-1">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className={`grid grid-cols-1 gap-3 rounded-md px-4 py-3 md:items-center ${GRID_COLS}`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Skeleton className="h-4 w-4 shrink-0" />
              <SkeletonStrong className={`h-3.5 ${index % 2 === 0 ? 'w-36' : 'w-48'} max-w-full`} />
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
