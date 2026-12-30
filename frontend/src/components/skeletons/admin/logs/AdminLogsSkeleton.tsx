'use client';

import React from 'react';

export function AdminLogsSkeleton() {
  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans animate-pulse" aria-busy="true" aria-live="polite">
      <div className="flex flex-col space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4">
          <div className="max-w-full">
            <div className="h-7 w-36 bg-surface-strong rounded-md mb-2" />
            <div className="h-4 w-72 max-w-full bg-surface-card rounded-md" />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-[10px]">
          <div className="h-[42px] w-full shrink-0 sm:flex-1 sm:shrink bg-surface-2 border border-foreground/[0.06] rounded-[7px]" />
          <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-[7px] w-full sm:w-auto sm:shrink-0">
            <div className="h-[42px] w-full sm:w-[115px] bg-surface-2 border border-foreground/[0.06] rounded-lg" />
            <div className="h-[42px] w-full sm:w-[180px] bg-surface-2 border border-foreground/[0.06] rounded-lg" />
          </div>
        </div>

        <div className="w-full font-sans">
          <div className="hidden md:grid grid-cols-[2fr_1.5fr_110px_140px_96px_44px] gap-4 px-4 sm:px-5 pb-3 border-b border-foreground/[0.06]">
            <div className="h-2.5 w-16 bg-surface-card rounded" />
            <div className="h-2.5 w-28 bg-surface-card rounded" />
            <div className="h-2.5 w-14 bg-surface-card rounded" />
            <div className="h-2.5 w-12 bg-surface-card rounded" />
            <div className="h-2.5 w-16 bg-surface-card rounded" />
            <div className="h-2.5 w-6 bg-surface-card rounded ms-auto" />
          </div>

          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
            {Array.from({ length: 8 }, (_, i) => (
              <div
                key={i}
                className="flex flex-col gap-2 px-4 py-4 sm:px-5 md:grid md:grid-cols-[2fr_1.5fr_110px_140px_96px_44px] md:gap-4 md:items-center"
              >
                <div className="flex items-start justify-between gap-2.5 md:contents">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="h-4 w-40 max-w-full bg-surface-strong rounded" />
                    <div className="h-2.5 w-28 max-w-full bg-surface-card rounded" />
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 pt-0.5 md:hidden">
                    <div className="h-4 w-14 bg-surface border border-foreground/[0.06] rounded-full" />
                    <div className="h-6 w-6 rounded bg-surface-card" />
                  </div>
                </div>
                <div className="space-y-1.5 min-w-0">
                  <div className="h-3.5 w-52 max-w-full bg-surface-card rounded md:hidden" />
                  <div className="hidden md:block h-3.5 w-24 bg-surface-strong rounded" />
                  <div className="hidden md:block h-2.5 w-36 bg-surface-card rounded" />
                </div>
                <div className="hidden md:block">
                  <div className="h-5 w-16 bg-surface border border-foreground/[0.06] rounded-full" />
                </div>
                <div>
                  <div className="h-3 w-32 bg-surface-card rounded" />
                </div>
                <div className="hidden md:flex items-center gap-1.5">
                  <div className="h-3.5 w-16 bg-surface-card rounded" />
                </div>
                <div className="hidden md:flex md:justify-end">
                  <div className="w-6 h-6 rounded bg-surface-card" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-foreground/[0.06]">
          <div className="h-4 w-32 bg-surface-card rounded" />
          <div className="flex items-center gap-1">
            <div className="h-8 w-8 bg-surface border border-foreground/[0.06] rounded-md" />
            <div className="h-8 w-8 bg-surface-strong rounded-md" />
            <div className="h-8 w-8 bg-surface border border-foreground/[0.06] rounded-md" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default AdminLogsSkeleton;
