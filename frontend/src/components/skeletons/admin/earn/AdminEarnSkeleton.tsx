'use client';

import React from 'react';

export interface AdminEarnSkeletonProps {
  rows?: number;
}

export function AdminEarnSkeleton({ rows = 2 }: AdminEarnSkeletonProps) {
  const taskCols = 'lg:grid-cols-[1.6fr_2fr_110px_110px_110px_90px]';
  const discordCols = 'lg:grid-cols-[1.6fr_2.2fr_110px_110px_90px]';

  return (
    <div className="space-y-10 animate-in fade-in duration-200" aria-busy="true" aria-live="polite">
      <section>
        <div className="mb-4 space-y-1.5">
          <div className="h-4 w-36 bg-surface-strong rounded animate-pulse" />
          <div className="h-3 w-64 bg-surface-card rounded animate-pulse" />
        </div>
        <div className="w-full">
          <div className={`hidden gap-4 lg:grid ${taskCols} border-b border-foreground/[0.06] px-5 pb-3`}>
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-20 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse ms-auto" />
          </div>
          <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
            <div className={`grid grid-cols-1 gap-4 px-5 py-4 ${taskCols} lg:items-center`}>
              <div className="flex items-center gap-3">
                <div className="h-7 w-7 shrink-0 rounded-full bg-surface-card animate-pulse" />
                <div className="space-y-1.5">
                  <div className="w-28 h-4 bg-surface-strong rounded animate-pulse" />
                  <div className="w-32 h-3 bg-surface-card rounded animate-pulse" />
                </div>
              </div>
              <div className="hidden lg:block w-52 h-3.5 bg-surface-card rounded animate-pulse" />
              <div className="w-16 h-4 bg-surface-strong rounded animate-pulse" />
              <div className="w-16 h-4 bg-surface-card rounded animate-pulse" />
              <div className="w-14 h-4 bg-surface-card rounded animate-pulse" />
              <div className="flex lg:justify-end gap-1.5">
                <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="h-4 w-44 bg-surface-strong rounded animate-pulse" />
            <div className="h-3 w-72 bg-surface-card rounded animate-pulse" />
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="h-3 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-7 w-32 bg-surface-card rounded-md animate-pulse" />
          </div>
        </div>
        <div className="w-full">
          <div className={`hidden gap-4 lg:grid ${discordCols} border-b border-foreground/[0.06] px-5 pb-3`}>
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-20 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse ms-auto" />
          </div>
          <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
            {Array.from({ length: rows }).map((_, index) => (
              <div key={index} className={`grid grid-cols-1 gap-4 px-5 py-4 ${discordCols} lg:items-center`}>
                <div className="flex items-center gap-3">
                  <div className="h-7 w-7 shrink-0 rounded-full bg-surface-card animate-pulse" />
                  <div className="space-y-1.5">
                    <div className="w-28 h-4 bg-surface-strong rounded animate-pulse" />
                    <div className="w-36 h-3 bg-surface-card rounded animate-pulse" />
                  </div>
                </div>
                <div className="hidden lg:block w-56 h-3.5 bg-surface-card rounded animate-pulse" />
                <div className="w-16 h-4 bg-surface-strong rounded animate-pulse" />
                <div className="w-14 h-4 bg-surface-card rounded animate-pulse" />
                <div className="flex lg:justify-end gap-1.5">
                  <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
                  <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default AdminEarnSkeleton;
