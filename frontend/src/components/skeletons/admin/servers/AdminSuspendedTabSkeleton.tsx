'use client';

import React from 'react';
import { AdminServersTabSkeleton } from './AdminServersTabSkeleton';

interface AdminSuspendedTabSkeletonProps {
  rows?: number;
}

export function AdminSuspendedTabSkeleton({ rows = 6 }: AdminSuspendedTabSkeletonProps) {
  return <AdminServersTabSkeleton rows={rows} />;
}

export default AdminSuspendedTabSkeleton;
