'use client';

import React from 'react';
import { AdminLedgerFiltersSkeleton, AdminLedgerTableSkeleton } from '@/components/skeletons/admin/ledger';

export interface AdminStoreLedgerSkeletonProps {
  rows?: number;
}

export function AdminStoreLedgerSkeleton(_props: AdminStoreLedgerSkeletonProps) {
  return (
    <div className="space-y-6 animate-in fade-in duration-300" aria-busy="true" aria-live="polite">
      <div className="mb-6 flex flex-col gap-1.5">
        <div className="h-6 w-36 bg-surface-strong rounded animate-pulse" />
        <div className="h-3 w-64 max-w-full bg-surface-card rounded animate-pulse mt-0.5" />
      </div>

      <AdminLedgerFiltersSkeleton />
      <AdminLedgerTableSkeleton />

      <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-foreground/[0.06] pt-5">
        <div className="h-3 w-32 bg-surface-card rounded animate-pulse" />
        <div className="flex items-center gap-1">
          <div className="w-8 h-8 rounded-md bg-surface-2 border border-foreground/[0.07] animate-pulse" />
          <div className="h-3 w-12 bg-surface-card rounded mx-2 animate-pulse" />
          <div className="w-8 h-8 rounded-md bg-surface-2 border border-foreground/[0.07] animate-pulse" />
        </div>
      </div>
    </div>
  );
}

export default AdminStoreLedgerSkeleton;
