'use client';

import React from 'react';

interface AdminUserOverviewSkeletonProps {
  showHeader?: boolean;
}

const OVERVIEW_ROWS = [
  { labelW: 'w-16', descW: 'w-48', valW: 'w-16', isRole: false, isAvatar: true },
  { labelW: 'w-20', descW: 'w-56', valW: 'w-28', isRole: false, isAvatar: false },
  { labelW: 'w-20', descW: 'w-44', valW: 'w-32', isRole: false, isAvatar: false },
  { labelW: 'w-24', descW: 'w-64', valW: 'w-40', isRole: false, isAvatar: false },
  { labelW: 'w-12', descW: 'w-52', valW: 'w-24', isRole: true, isAvatar: false },
  { labelW: 'w-14', descW: 'w-60', valW: 'w-16', isRole: false, isAvatar: false },
];

export function AdminUserOverviewSkeleton({
  showHeader = true,
}: AdminUserOverviewSkeletonProps) {
  return (
    <div className="space-y-8">
      <section>
        {showHeader && (
          <div className="mb-5">
            <div className="h-7 w-32 bg-surface-strong rounded animate-pulse" />
            <div className="h-4 w-56 bg-surface-card rounded animate-pulse mt-2" />
          </div>
        )}

        <div className="divide-y divide-foreground/[0.06]">
          {OVERVIEW_ROWS.map((row, i) => (
            <div key={i} className="px-4 py-4 sm:px-5">
              <div className="flex flex-col gap-2.5 md:grid md:gap-4 md:grid-cols-[minmax(250px,1fr)_1fr_auto] md:items-start">
                <div className="flex items-center justify-between gap-3 md:contents">
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    {row.isAvatar ? (
                      <div className="w-[52px] h-[52px] rounded-full bg-surface-card animate-pulse shrink-0" />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center">
                        <div className="h-4 w-4 rounded bg-surface-card animate-pulse" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className={`h-4 ${row.labelW} max-w-full bg-surface-strong rounded animate-pulse`} />
                      <div className={`h-3 ${row.descW} max-w-full bg-surface-card rounded animate-pulse mt-1`} />
                    </div>
                  </div>
                  {!row.isRole && (
                    <div className="h-8 w-[64px] shrink-0 rounded-lg border border-foreground/[0.06] bg-surface animate-pulse md:hidden" />
                  )}
                </div>

                <div className={`${row.isRole ? 'md:col-span-2' : ''} ${row.isAvatar ? 'hidden md:block' : 'ps-[50px] md:ps-0'}`}>
                  <div className="flex min-h-7 md:h-9 min-w-0 items-center md:justify-end gap-2">
                    {row.isRole ? (
                      <div className="flex items-center gap-2.5 w-full md:justify-end">
                        <div className="h-9 w-full max-w-[200px] rounded-lg border border-foreground/[0.06] bg-surface animate-pulse" />
                      </div>
                    ) : (
                      <div className={`h-4 ${row.valW} max-w-full bg-surface-strong rounded animate-pulse`} />
                    )}
                  </div>
                </div>

                {!row.isRole && (
                  <div className="hidden md:flex items-center justify-end">
                    <div className="h-9 w-[68px] rounded-lg border border-foreground/[0.06] bg-surface animate-pulse" />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default AdminUserOverviewSkeleton;
