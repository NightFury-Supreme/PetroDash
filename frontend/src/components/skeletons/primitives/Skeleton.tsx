import React from 'react';

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return <div className={`rounded bg-surface-card animate-pulse ${className}`} />;
}

export function SkeletonStrong({ className = '' }: SkeletonProps) {
  return <div className={`rounded bg-surface-strong animate-pulse ${className}`} />;
}

interface SkeletonMetricStripProps {
  count?: number;
  colsClass?: string;
  className?: string;
  withBottomRow?: boolean;
}

export function SkeletonMetricStrip({
  count = 4,
  colsClass = 'sm:grid-cols-2 lg:grid-cols-4',
  className = '',
  withBottomRow = true,
}: SkeletonMetricStripProps) {
  return (
    <section
      className={`grid grid-cols-1 border-y border-foreground/[0.06] divide-y divide-foreground/[0.06] sm:divide-y-0 ${colsClass} ${className}`}
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="flex flex-col px-6 py-5 sm:border-e sm:border-foreground/[0.06] sm:last:border-e-0"
        >
          <div className="flex items-center gap-2">
            <Skeleton className="h-[14px] w-[14px]" />
            <Skeleton className="h-3 w-20" />
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <SkeletonStrong className="h-7 w-16" />
            <Skeleton className="h-3 w-10" />
          </div>
          {withBottomRow && (
            <div className="mt-2 flex items-center gap-2">
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-3 w-12" />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

export default Skeleton;
