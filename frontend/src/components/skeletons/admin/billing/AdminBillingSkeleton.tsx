import React from 'react';
import type { BillingMode } from '@/utils/billing';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';
import { AdminBillingSidebarSkeleton } from './AdminBillingSidebarSkeleton';
import { AdminBillingTabSkeleton, type AdminBillingSkeletonTab } from './AdminBillingTabSkeleton';

interface AdminBillingSkeletonProps {
  mode?: BillingMode | null;
  tab?: AdminBillingSkeletonTab;
}

export function AdminBillingSkeleton({ mode = null, tab = 'overview' }: AdminBillingSkeletonProps) {
  const sidebarCount = mode === 'hourly' ? 7 : mode === 'classic' ? 8 : 7;

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6 text-foreground" aria-busy="true" aria-live="polite">
      <div className="space-y-4 sm:space-y-6">
        <header>
          <SkeletonStrong className="h-8 w-44" />
          <Skeleton className="mt-2 h-4 w-72 max-w-full" />
        </header>

        <div className="flex flex-col items-start gap-4 lg:gap-8 lg:flex-row">
          <AdminBillingSidebarSkeleton items={sidebarCount} />
          <div className="w-full min-w-0 flex-1 space-y-6">
            <AdminBillingTabSkeleton tab={tab} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default AdminBillingSkeleton;
