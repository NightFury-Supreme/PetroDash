import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

function NavItemSkeleton({ active = false }: { active?: boolean }) {
  return (
    <div
      className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 ${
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
      <div className="sticky top-6">
        <div className="mb-4">
          <Skeleton className="h-3 w-24" />
        </div>
        <nav className="space-y-1">
          <NavItemSkeleton active />
          <NavItemSkeleton />
          <NavItemSkeleton />
        </nav>

        <div className="mt-6 mb-3 border-t border-line-card pt-5">
          <Skeleton className="h-3 w-16" />
        </div>
        <nav className="space-y-1">
          {Array.from({ length: 7 }).map((_, index) => (
            <NavItemSkeleton key={index} />
          ))}
        </nav>

        <div className="mt-6 border-t border-line-card pt-4">
          <nav className="space-y-1">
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
