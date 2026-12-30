import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

interface AdminBillingSidebarSkeletonProps {
  items?: number;
}

export function AdminBillingSidebarSkeleton({ items = 7 }: AdminBillingSidebarSkeletonProps) {
  return (
    <aside className="w-full shrink-0 pt-1 lg:w-48">
      <div className="lg:sticky lg:top-6">
        <Skeleton className="mb-2 lg:mb-4 h-3 w-20" />
        <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:overflow-visible lg:pb-0">
          {Array.from({ length: items }).map((_, index) => (
            <div
              key={index}
              className={`flex shrink-0 lg:w-full items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2 ${
                index === 0 ? 'bg-surface' : ''
              }`}
            >
              <SkeletonStrong className={`h-4 w-4 shrink-0 ${index === 0 ? '' : 'opacity-60'}`} />
              <Skeleton className={`h-3.5 ${index === 0 ? 'w-20 bg-surface-strong' : 'w-24'}`} />
            </div>
          ))}
        </nav>
      </div>
    </aside>
  );
}

export default AdminBillingSidebarSkeleton;
