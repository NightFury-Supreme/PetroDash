import React from 'react';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';
import {
  AdminStoreCouponsSkeleton,
  AdminStoreLedgerSkeleton,
  AdminStorePlansSkeleton,
  AdminStoreShopSkeleton,
} from '@/components/skeletons/admin/store';
import { AdminBillingOverviewSkeleton } from './AdminBillingOverviewSkeleton';

export type AdminBillingSkeletonTab =
  | 'overview'
  | 'rates'
  | 'topup'
  | 'bounds'
  | 'planSettings'
  | 'renewal'
  | 'plans'
  | 'shop'
  | 'coupons'
  | 'ledger'
  | 'paypal';

interface AdminBillingTabSkeletonProps {
  tab?: AdminBillingSkeletonTab;
}

export function AdminBillingTabSkeleton({ tab = 'overview' }: AdminBillingTabSkeletonProps) {
  switch (tab) {
    case 'rates':
      return <AdminSettingsTabSkeleton rows={6} />;
    case 'topup':
      return <AdminSettingsTabSkeleton rows={4} />;
    case 'bounds':
      return <AdminSettingsTabSkeleton rows={9} />;
    case 'planSettings':
      return <AdminSettingsTabSkeleton rows={4} />;
    case 'renewal':
      return <AdminSettingsTabSkeleton rows={5} />;
    case 'plans':
      return <AdminStorePlansSkeleton />;
    case 'shop':
      return <AdminStoreShopSkeleton />;
    case 'coupons':
      return <AdminStoreCouponsSkeleton />;
    case 'ledger':
      return <AdminStoreLedgerSkeleton />;
    case 'paypal':
      return <AdminSettingsTabSkeleton rows={1} />;
    case 'overview':
    default:
      return <AdminBillingOverviewSkeleton />;
  }
}

export default AdminBillingTabSkeleton;
