'use client';

import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

interface AdminEggsSkeletonProps {
  isHourly?: boolean;
}

function SkeletonRow({ gridCols, isHourly }: { gridCols: string; isHourly: boolean }) {
  return (
    <div className={`grid grid-cols-1 gap-4 px-5 py-5 ${gridCols} lg:items-center`}>
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <Skeleton className="w-6 h-6 bg-surface border border-foreground/[0.06] shrink-0" />
          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
            <SkeletonStrong className="h-4 w-32" />
            <Skeleton className="h-3 w-48 max-w-full" />
          </div>
        </div>
      </div>

      <div className="min-w-0">
        <SkeletonStrong className="h-3.5 w-10" />
      </div>

      <div className="min-w-0">
        <SkeletonStrong className="h-3.5 w-10" />
      </div>

      {isHourly && (
        <div className="min-w-0">
          <SkeletonStrong className="h-3.5 w-14" />
        </div>
      )}

      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <Skeleton className="h-3.5 w-3.5" />
          <SkeletonStrong className="h-3.5 w-6" />
        </div>
      </div>

      <div className="min-w-0 mt-2 lg:mt-0">
        <div className="flex lg:justify-end gap-2">
          <Skeleton className="w-7 h-7 bg-foreground/[0.02] border border-foreground/[0.04]" />
          <Skeleton className="w-7 h-7 bg-surface" />
        </div>
      </div>
    </div>
  );
}

function SkeletonCategory({ rowCount, isHourly }: { rowCount: number; isHourly: boolean }) {
  const gridCols = isHourly
    ? 'lg:grid-cols-[2fr_100px_100px_100px_80px_100px]'
    : 'lg:grid-cols-[2fr_100px_100px_80px_100px]';

  return (
    <div className="w-full">
      <SkeletonStrong className="mb-4 ms-2 h-6 w-28" />

      <div className="w-full">
        <div className={`hidden gap-4 lg:grid ${gridCols} border-b border-foreground/[0.06] px-5 pb-3`}>
          <Skeleton className="h-2.5 w-16" />
          <Skeleton className="h-2.5 w-12" />
          <Skeleton className="h-2.5 w-10" />
          {isHourly && <Skeleton className="h-2.5 w-14" />}
          <Skeleton className="h-2.5 w-10" />
          <Skeleton className="h-2.5 w-12 ms-auto" />
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          {Array.from({ length: rowCount }).map((_, i) => (
            <SkeletonRow key={i} gridCols={gridCols} isHourly={isHourly} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function AdminEggsSkeleton({ isHourly = false }: AdminEggsSkeletonProps) {
  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans" aria-busy="true" aria-live="polite">
      <div className="flex flex-col space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex flex-col gap-1.5">
            <SkeletonStrong className="h-8 w-24" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
          <Skeleton className="h-8 w-24 bg-surface border border-foreground/[0.06] rounded-md" />
        </div>

        <section className="mt-[25px]">
          <div className="flex flex-col sm:flex-row items-center gap-[10px]">
            <Skeleton className="h-[42px] flex-1 w-full bg-surface-2 border border-foreground/[0.06] rounded-[7px]" />
            <Skeleton className="h-[42px] w-full sm:w-[180px] shrink-0 bg-surface-2 border border-foreground/[0.06] rounded-[7px]" />
          </div>
        </section>

        <div className="space-y-8 mt-6">
          <SkeletonCategory rowCount={3} isHourly={isHourly} />
          <SkeletonCategory rowCount={2} isHourly={isHourly} />
        </div>
      </div>
    </div>
  );
}
