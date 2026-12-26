import React from 'react';
import type { BillingMode } from '@/utils/billing';
import { SkeletonMetricStrip } from '@/components/skeletons/primitives';

interface DashboardStatsSkeletonProps {
  isHourly?: boolean;
  mode?: BillingMode | null;
}

export function DashboardStatsSkeleton(_props: DashboardStatsSkeletonProps) {
  return <SkeletonMetricStrip count={4} colsClass="sm:grid-cols-2 lg:grid-cols-4" />;
}

export default DashboardStatsSkeleton;
