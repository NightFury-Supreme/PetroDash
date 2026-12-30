'use client';

import React from 'react';

interface AdminUserPlansSkeletonProps {
  showHeader?: boolean;
}

const PLAN_ITEMS = [
  { nameW: 'w-36', idW: 'w-28' },
  { nameW: 'w-28', idW: 'w-32' },
];

export function AdminUserPlansSkeleton({
  showHeader = true,
}: AdminUserPlansSkeletonProps) {
  return (
    <div className="space-y-10">
      <section>
        {showHeader && (
          <div className="mb-4 sm:mb-5">
            <div className="h-6 w-36 max-w-full bg-surface-strong rounded animate-pulse" />
            <div className="h-4 w-64 max-w-full bg-surface-card rounded animate-pulse mt-2" />
          </div>
        )}

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
          {PLAN_ITEMS.map((plan, i) => (
            <div key={i} className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:grid lg:gap-4 lg:grid-cols-[minmax(190px,1.5fr)_68px_110px_135px_125px_115px_64px] lg:items-center">
              <div className="flex items-start justify-between gap-3 lg:contents">
                <div className="space-y-1.5 min-w-0">
                  <div className={`h-4 ${plan.nameW} max-w-full bg-surface-strong rounded animate-pulse`} />
                  <div className={`h-3 ${plan.idW} max-w-full bg-surface-card rounded animate-pulse`} />
                </div>
                <div className="h-4 w-14 shrink-0 bg-surface-strong rounded-full animate-pulse lg:hidden" />
              </div>
              <div className="grid grid-cols-2 gap-3 lg:contents">
                <div className="h-3.5 w-10 bg-surface-card rounded animate-pulse" />
                <div className="h-3.5 w-16 bg-surface-card rounded animate-pulse" />
                <div className="h-3.5 w-20 bg-surface-card rounded animate-pulse" />
                <div className="h-3.5 w-20 bg-surface-card rounded animate-pulse" />
              </div>
              <div className="hidden lg:block h-4 w-16 bg-surface-strong rounded-full animate-pulse" />
              <div className="flex justify-end">
                <div className="h-7 w-7 rounded-md bg-surface animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        {showHeader && (
          <div className="mb-4 sm:mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="h-6 w-32 max-w-full bg-surface-strong rounded animate-pulse" />
              <div className="h-4 w-56 max-w-full bg-surface-card rounded animate-pulse mt-2" />
            </div>
            <div className="h-8 sm:h-[38px] w-28 self-start sm:self-auto rounded-md sm:rounded-lg bg-surface border border-foreground/[0.06] animate-pulse" />
          </div>
        )}

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
          {PLAN_ITEMS.map((plan, i) => (
            <div key={i} className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:grid lg:gap-4 lg:grid-cols-[minmax(190px,1.5fr)_68px_110px_135px_125px_115px_64px] lg:items-center">
              <div className="flex items-start justify-between gap-3 lg:contents">
                <div className="space-y-1.5 min-w-0">
                  <div className={`h-4 ${plan.nameW} max-w-full bg-surface-strong rounded animate-pulse`} />
                  <div className={`h-3 ${plan.idW} max-w-full bg-surface-card rounded animate-pulse`} />
                </div>
                <div className="h-4 w-14 shrink-0 bg-surface-strong rounded-full animate-pulse lg:hidden" />
              </div>
              <div className="grid grid-cols-2 gap-3 lg:contents">
                <div className="h-3.5 w-8 bg-surface-card rounded animate-pulse" />
                <div className="h-3.5 w-14 bg-surface-card rounded animate-pulse" />
                <div className="h-3.5 w-20 bg-surface-card rounded animate-pulse" />
                <div className="h-3.5 w-20 bg-surface-card rounded animate-pulse" />
              </div>
              <div className="hidden lg:block h-4 w-16 bg-surface-strong rounded-full animate-pulse" />
              <div className="flex justify-end">
                <div className="h-7 w-7 rounded-md bg-surface animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default AdminUserPlansSkeleton;
