import React from 'react';
import { GiftCodesTableSkeleton } from './GiftCodesTableSkeleton';

export function GiftCodesSkeleton() {
  return (
    <section>
      <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 items-start pt-2 sm:pt-6">
        <aside className="hidden lg:block w-48 shrink-0">
          <div className="sticky top-6">
            <div className="mb-4">
              <div className="h-3 bg-surface-card rounded w-20 animate-pulse" />
            </div>
            <div className="flex flex-col space-y-1">
              <div className="h-9 bg-surface rounded-lg w-full animate-pulse" />
              <div className="h-9 bg-transparent rounded-lg w-full animate-pulse" />
            </div>
            <div className="mt-8 pt-4">
              <div className="space-y-2">
                <div className="h-2 bg-surface-card rounded w-full animate-pulse" />
                <div className="h-2 bg-surface-card rounded w-4/5 animate-pulse" />
              </div>
            </div>
          </div>
        </aside>

        <div className="flex-1 min-w-0 w-full dashboard-content-wrapper mb-2 sm:mb-6">
          <div className="mb-4">
            <div className="h-3 bg-surface-card rounded w-24 mb-1 animate-pulse" />
            <div className="h-5 bg-surface-strong rounded w-40 max-w-full mt-1 animate-pulse" />
            <div className="h-3 bg-surface-card rounded w-72 max-w-full mt-2 animate-pulse" />
            <div className="mt-3 flex flex-row overflow-x-auto scrollbar-none gap-1 lg:hidden">
              <div className="h-9 bg-surface rounded-lg w-24 animate-pulse shrink-0" />
              <div className="h-9 bg-transparent rounded-lg w-24 animate-pulse shrink-0" />
            </div>
          </div>

          <div className="mt-4">
            <GiftCodesTableSkeleton />
          </div>
        </div>
      </div>
    </section>
  );
}

export default GiftCodesSkeleton;
