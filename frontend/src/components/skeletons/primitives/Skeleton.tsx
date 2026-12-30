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
  itemBorderClassName?: string;
  className?: string;
  withBottomRow?: boolean;
}

export function SkeletonMetricStrip({
  count = 4,
  colsClass = 'grid-cols-2 lg:grid-cols-4',
  itemBorderClassName = 'border-b border-foreground/[0.06] odd:border-e [&:nth-last-child(-n+2)]:border-b-0 lg:border-b-0 lg:border-e lg:last:border-e-0',
  className = '',
  withBottomRow = true,
}: SkeletonMetricStripProps) {
  return (
    <section
      className={`grid border-y border-foreground/[0.06] ${colsClass} ${className}`}
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className={`flex flex-col min-w-0 px-3.5 py-3.5 sm:px-6 sm:py-5 ${itemBorderClassName}`}
        >
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Skeleton className="h-[14px] w-[14px] shrink-0" />
            <Skeleton className="h-2.5 w-16 sm:w-20" />
          </div>
          <div className="mt-2.5 sm:mt-3 flex items-baseline gap-1.5">
            <SkeletonStrong className="h-6 sm:h-7 w-14 sm:w-16" />
            <Skeleton className="h-3 w-10" />
          </div>
          {withBottomRow && (
            <div className="mt-1.5 sm:mt-2 flex items-center gap-2">
              <Skeleton className="h-3 w-12 sm:w-14" />
              <Skeleton className="h-3 w-10 sm:w-12" />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

export default Skeleton;
