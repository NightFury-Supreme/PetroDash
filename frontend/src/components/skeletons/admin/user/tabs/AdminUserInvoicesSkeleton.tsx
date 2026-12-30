'use client';

import React from 'react';

interface AdminUserInvoicesSkeletonProps {
  showHeader?: boolean;
  showTableHead?: boolean;
  showPagination?: boolean;
  rows?: number;
}

const INVOICE_ROWS = [
  { idW: 'w-32', dateW: 'w-20', planW: 'w-24', amountW: 'w-16' },
  { idW: 'w-28', dateW: 'w-24', planW: 'w-32', amountW: 'w-14' },
  { idW: 'w-36', dateW: 'w-20', planW: 'w-20', amountW: 'w-16' },
  { idW: 'w-30', dateW: 'w-24', planW: 'w-28', amountW: 'w-14' },
];

export function AdminUserInvoicesSkeleton({
  showHeader = true,
  showTableHead = true,
  showPagination,
  rows = 4,
}: AdminUserInvoicesSkeletonProps) {
  const displayRows = INVOICE_ROWS.slice(0, rows);
  const shouldShowPagination = showPagination !== undefined ? showPagination : showHeader;

  const content = (
    <>
      {showTableHead && (
        <div className="hidden gap-4 grid-cols-[1.8fr_1fr_1.5fr_1fr_1fr_70px] border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 md:grid">
          <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-10 bg-surface-card rounded animate-pulse ms-auto" />
        </div>
      )}

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
        {displayRows.map((row, i) => (
          <div
            key={i}
            className="flex flex-col gap-2.5 px-4 py-4 sm:px-5 md:grid md:gap-4 md:py-5 md:grid-cols-[1.8fr_1fr_1.5fr_1fr_1fr_70px] md:items-center"
          >
            <div className="flex items-start justify-between gap-3 md:contents">
              <div className="min-w-0 space-y-1 md:order-1">
                <div className={`h-3.5 ${row.planW} max-w-full rounded bg-surface-strong animate-pulse md:hidden`} />
                <div className={`h-3 ${row.idW} max-w-full rounded bg-surface-card font-mono animate-pulse`} />
              </div>
              <div className={`h-3.5 ${row.amountW} shrink-0 rounded bg-surface-strong animate-pulse md:hidden`} />
            </div>
            <div className="hidden md:block md:order-2 min-w-0">
              <div className={`h-3.5 ${row.dateW} rounded bg-surface-card animate-pulse`} />
            </div>
            <div className="hidden md:block md:order-3 min-w-0">
              <div className={`h-3.5 ${row.planW} rounded bg-surface-strong animate-pulse`} />
            </div>
            <div className="hidden md:block md:order-4 min-w-0">
              <div className={`h-3.5 ${row.amountW} rounded bg-surface-strong animate-pulse`} />
            </div>
            <div className="flex items-center justify-between gap-3 md:contents">
              <div className="flex items-center gap-3 md:order-5">
                <div className={`h-3 ${row.dateW} rounded bg-surface-card animate-pulse md:hidden`} />
                <div className="h-4 w-16 rounded bg-surface-strong animate-pulse" />
              </div>
              <div className="shrink-0 md:order-6 md:text-end">
                <div className="inline-flex items-center h-4 w-10 bg-surface-strong rounded animate-pulse md:ms-auto" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {shouldShowPagination && (
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-foreground/[0.06] pt-5">
          <div className="h-3 w-40 bg-surface-card rounded animate-pulse" />
          <div className="flex items-center gap-1">
            <div className="h-8 w-8 rounded-md border border-foreground/[0.06] bg-surface animate-pulse" />
            <div className="h-8 w-8 rounded-md bg-surface-strong animate-pulse" />
            <div className="h-8 w-8 rounded-md border border-foreground/[0.06] bg-surface animate-pulse" />
          </div>
        </div>
      )}
    </>
  );

  if (!showHeader) {
    return content;
  }

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <div className="h-7 w-40 bg-surface-strong rounded animate-pulse" />
            <div className="h-4 w-64 bg-surface-card rounded animate-pulse mt-2" />
          </div>
        </div>
        {content}
      </section>
    </div>
  );
}

export default AdminUserInvoicesSkeleton;
