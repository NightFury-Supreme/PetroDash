import React from 'react';

export function DrawerPlanSkeleton() {
  return (
    <div className="space-y-6 pb-8 animate-pulse" aria-busy="true">
      <div className="space-y-4">
        <div className="h-3 w-28 rounded bg-surface-strong" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <div className="h-3 w-20 rounded bg-surface-card" />
            <div className="h-11 w-full rounded-lg border border-foreground/[0.06] bg-surface-2" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-16 rounded bg-surface-card" />
            <div className="h-11 w-full rounded-lg border border-foreground/[0.06] bg-surface-2" />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <div className="h-3 w-24 rounded bg-surface-card" />
            <div className="h-[88px] w-full rounded-lg border border-foreground/[0.06] bg-surface-2" />
          </div>
        </div>
        <div className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
          <div className="flex items-center justify-between py-4">
            <div className="space-y-1.5">
              <div className="h-3.5 w-20 rounded bg-surface-strong" />
              <div className="h-3 w-44 rounded bg-surface-card" />
            </div>
            <div className="h-6 w-40 rounded bg-surface-card" />
          </div>
          <div className="flex items-center justify-between py-4">
            <div className="space-y-1.5">
              <div className="h-3.5 w-28 rounded bg-surface-strong" />
              <div className="h-3 w-52 rounded bg-surface-card" />
            </div>
            <div className="h-6 w-11 shrink-0 rounded-full bg-surface-card" />
          </div>
        </div>
      </div>

      <div className="space-y-4 border-t border-foreground/[0.06] pt-6">
        <div className="h-3 w-36 rounded bg-surface-strong" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="h-3 w-24 rounded bg-surface-card" />
              <div className="h-11 w-full rounded-lg border border-foreground/[0.06] bg-surface-2" />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4 border-t border-foreground/[0.06] pt-6">
        <div className="h-3 w-32 rounded bg-surface-strong" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="h-3 w-24 rounded bg-surface-card" />
              <div className="h-11 w-full rounded-lg border border-foreground/[0.06] bg-surface-2" />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4 border-t border-foreground/[0.06] pt-6">
        <div className="h-3 w-32 rounded bg-surface-strong" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="h-3 w-20 rounded bg-surface-card" />
              <div className="h-11 w-full rounded-lg border border-foreground/[0.06] bg-surface-2" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default DrawerPlanSkeleton;
