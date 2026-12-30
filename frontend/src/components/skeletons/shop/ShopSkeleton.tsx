'use client';

import React from 'react';
import type { BillingMode } from '@/utils/billing';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';
import { ShopSidebarSkeleton } from './ShopSidebarSkeleton';
import { ShopItemsSkeleton } from './ShopItemsSkeleton';
import { PlansViewSkeleton } from './PlansViewSkeleton';
import { CreditTopUpSkeleton } from './CreditTopUpSkeleton';

interface ShopSkeletonProps {
  mode?: BillingMode | null;
  tab?: 'items' | 'plans';
}

export function ShopSkeleton({ mode = null, tab = 'items' }: ShopSkeletonProps) {
  if (mode === 'hourly') {
    return (
      <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans">
        <div className="flex flex-col h-full space-y-6">
          <CreditTopUpSkeleton />
        </div>
      </div>
    );
  }

  if (mode === null) {
    return (
      <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans" aria-busy="true" aria-live="polite">
        <div className="flex flex-col h-full space-y-6">
          <header className="space-y-2">
            <SkeletonStrong className="h-8 w-36" />
            <Skeleton className="h-3.5 w-64 max-w-full" />
          </header>
          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5 sm:py-5">
                <div className="space-y-2 flex-1 min-w-0">
                  <SkeletonStrong className="h-4 w-40 max-w-full" />
                  <Skeleton className="h-3 w-64 max-w-full" />
                </div>
                <Skeleton className="h-8 w-20 shrink-0 rounded-md" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen" aria-busy="true" aria-live="polite">
      <div className="flex flex-col h-full space-y-6">
        <header className="flex items-start justify-between">
          <div>
            <SkeletonStrong className="h-8 w-32" />
            <Skeleton className="mt-1 h-3.5 w-64 max-w-full" />
          </div>
        </header>

        <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 items-start">
          <ShopSidebarSkeleton />

          <div className="flex-1 min-w-0 w-full">
            {tab === 'plans' ? <PlansViewSkeleton /> : <ShopItemsSkeleton />}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ShopSkeleton;
