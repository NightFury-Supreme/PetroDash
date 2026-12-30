import React from 'react';

export function AdminLedgerFiltersSkeleton() {
  return (
    <div className="flex flex-col space-y-4 mb-6">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-[10px]">
        <div className="w-full shrink-0 sm:flex-1 sm:shrink h-[42px] bg-surface-2 rounded-[7px] animate-pulse border border-foreground/[0.06] flex items-center px-[13px]">
          <div className="h-4 w-4 shrink-0 rounded-full bg-surface-card animate-pulse" />
          <div className="ms-2 h-3 w-48 max-w-full bg-surface-card rounded animate-pulse" />
        </div>

        <div className="flex items-center gap-[7px] w-full sm:w-auto">
          <div className="flex-1 min-w-0 sm:flex-none sm:w-[115px] h-[42px] bg-surface rounded-[7px] animate-pulse border border-foreground/[0.06]" />
          <div className="flex-1 min-w-0 sm:flex-none sm:w-[180px] h-[42px] bg-surface rounded-[7px] animate-pulse border border-foreground/[0.06]" />
        </div>
      </div>
    </div>
  );
}

export default AdminLedgerFiltersSkeleton;
