import React from 'react';

interface ShopItemsSkeletonProps {
  rows?: number;
}

export function ShopItemsSkeleton({ rows = 5 }: ShopItemsSkeletonProps) {
  return (
    <section className="mt-2 lg:mt-8">
      <div className="mb-3">
        <div className="h-7 w-28 bg-surface-strong rounded animate-pulse" />
        <div className="h-3.5 w-56 bg-surface-card rounded animate-pulse mt-1" />
      </div>

      <div className="w-full">
        <div className="hidden gap-4 grid-cols-[2fr_1fr_1fr_92px] border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/30 md:grid">
          <div className="h-2.5 bg-surface-card rounded w-16 animate-pulse mt-0.5" />
          <div className="h-2.5 bg-surface-card rounded w-16 animate-pulse mt-0.5" />
          <div className="h-2.5 bg-surface-card rounded w-12 animate-pulse mt-0.5" />
          <div className="h-2.5 bg-surface-card rounded w-12 animate-pulse ms-auto mt-0.5" />
        </div>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
          {Array.from({ length: rows }).map((_, i) => (
            <div
              key={i}
              className="flex flex-col gap-3 px-4 py-4 sm:px-5 md:grid md:grid-cols-[2fr_1fr_1fr_92px] md:gap-4 md:items-center"
            >
              <div className="flex items-start justify-between gap-3 md:contents">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center md:h-10 md:w-10">
                    <div className="h-5 w-5 rounded bg-surface animate-pulse" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="h-3.5 w-28 bg-surface-strong animate-pulse rounded" />
                    <div className="h-3 w-40 max-w-full bg-surface-card animate-pulse rounded" />
                  </div>
                </div>
                <div className="h-4 w-10 bg-surface-strong animate-pulse rounded md:hidden" />
              </div>
              <div className="flex items-center justify-between gap-3 md:contents">
                <div className="flex items-center gap-1.5 ps-12 md:ps-0">
                  <div className="h-4 w-10 md:h-5 bg-surface-strong animate-pulse rounded" />
                  <div className="h-3 w-6 bg-surface-card animate-pulse rounded" />
                </div>
                <div className="hidden md:flex items-center gap-1.5">
                  <div className="h-3.5 w-3.5 shrink-0 bg-surface-card animate-pulse rounded-full" />
                  <div className="h-5 w-12 bg-surface-strong animate-pulse rounded" />
                </div>
                <div className="flex justify-end shrink-0">
                  <div className="h-8 w-20 bg-surface border border-foreground/[0.06] animate-pulse rounded-md" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-1 px-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="h-3 w-36 bg-surface-card rounded animate-pulse" />
        <div className="h-3 w-44 bg-surface-card rounded animate-pulse" />
      </div>
    </section>
  );
}

export default ShopItemsSkeleton;
