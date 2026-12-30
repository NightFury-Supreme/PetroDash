import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

function NavItemSkeleton({ active = false }: { active?: boolean }) {
  return (
    <div
      className={`flex shrink-0 lg:w-full items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2 ${
        active ? 'bg-surface' : ''
      }`}
    >
      <SkeletonStrong className={`h-[17px] w-[17px] shrink-0 ${active ? '' : 'opacity-60'}`} />
      <Skeleton className={`h-3.5 ${active ? 'w-20 bg-surface-strong' : 'w-24'}`} />
    </div>
  );
}

export function ServerManageTabNavSkeleton() {
  return (
    <aside className="w-full shrink-0 pt-1 lg:w-48">
      <div className="lg:sticky lg:top-6">
        <div className="mb-2 lg:mb-4">
          <Skeleton className="h-3 w-24" />
        </div>
        <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
          <NavItemSkeleton active />
          <NavItemSkeleton />
          <NavItemSkeleton />
        </nav>

        <div className="mt-2 mb-2 border-t border-line-card pt-3 lg:mt-6 lg:mb-3 lg:pt-5">
          <Skeleton className="h-3 w-16" />
        </div>
        <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
          {Array.from({ length: 7 }).map((_, index) => (
            <NavItemSkeleton key={index} />
          ))}
        </nav>

        <div className="mt-2 border-t border-line-card pt-3 lg:mt-6 lg:pt-4">
          <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
            {Array.from({ length: 3 }).map((_, index) => (
              <NavItemSkeleton key={index} />
            ))}
          </nav>
        </div>
      </div>
    </aside>
  );
}

export default ServerManageTabNavSkeleton;
