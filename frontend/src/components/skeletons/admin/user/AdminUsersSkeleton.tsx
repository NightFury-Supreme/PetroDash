'use client';

import React from 'react';
import { AdminUsersTableSkeleton } from './AdminUsersTableSkeleton';

export default function AdminUsersSkeleton() {
  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="min-w-0">
            <div className="h-7 w-32 max-w-full bg-surface-strong rounded animate-pulse" />
            <div className="mt-2 h-4 w-48 max-w-full bg-surface-card rounded animate-pulse" />
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 items-start">
          <aside className="w-full lg:w-52 shrink-0 pt-1">
            <div className="flex flex-row overflow-x-auto scrollbar-none gap-1 pb-2 lg:flex-col lg:space-y-0.5 lg:overflow-visible lg:pb-0">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-9 w-28 lg:w-full bg-surface rounded-lg animate-pulse shrink-0"
                />
              ))}
            </div>
            <div className="hidden lg:block mt-8 border-t border-foreground/[0.06] pt-6">
              <div className="h-3 w-40 bg-surface-card rounded animate-pulse" />
              <div className="mt-1.5 h-3 w-32 bg-surface-card rounded animate-pulse" />
            </div>
          </aside>

          <div className="flex-1 min-w-0 w-full">
            <div className="flex flex-row items-center gap-2 sm:gap-2.5 mb-5 sm:mb-6">
              <div className="h-[42px] bg-surface-2 border border-foreground/[0.06] rounded-lg animate-pulse min-w-0 flex-1" />
              <div className="h-[42px] w-[132px] sm:w-[180px] bg-surface-2 border border-foreground/[0.06] rounded-lg animate-pulse shrink-0" />
            </div>

            <AdminUsersTableSkeleton showHeader={true} rows={8} />
          </div>
        </div>
      </div>
    </div>
  );
}
