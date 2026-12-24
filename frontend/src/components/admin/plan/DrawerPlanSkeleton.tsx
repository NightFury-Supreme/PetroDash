import React from 'react';

export function DrawerPlanSkeleton() {
  return (
    <div className="space-y-6 pb-8 animate-pulse">
      <div className="space-y-4">
        <div className="h-4 w-36 rounded bg-surface-strong" />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="h-3 w-20 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div>
            <div className="h-3 w-16 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div className="sm:col-span-2">
            <div className="h-3 w-24 rounded bg-surface-card mb-2" />
            <div className="h-[82px] w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div>
            <div className="h-3 w-20 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
            <div className="h-3 w-44 rounded bg-surface-card mt-1.5" />
          </div>
          <div>
            <div className="h-3 w-20 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
            <div className="h-3 w-40 rounded bg-surface-card mt-1.5" />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between py-2">
            <div className="space-y-1.5">
              <div className="h-3.5 w-28 rounded bg-surface-strong" />
              <div className="h-3 w-64 rounded bg-surface-card" />
            </div>
            <div className="h-6 w-11 rounded-full bg-surface border border-foreground/[0.06] shrink-0" />
          </div>
        </div>
      </div>

      <hr className="border-foreground/[0.06]" />

      <div className="space-y-4">
        <div className="h-4 w-44 rounded bg-surface-strong" />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="h-3 w-32 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div>
            <div className="h-3 w-36 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div>
            <div className="h-3 w-12 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
            <div className="h-3 w-40 rounded bg-surface-card mt-1.5" />
          </div>
          <div>
            <div className="h-3 w-32 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
            <div className="h-3 w-20 rounded bg-surface-card mt-1.5" />
          </div>
          <div className="sm:col-span-2">
            <div className="h-3 w-20 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
        </div>
      </div>

      <hr className="border-foreground/[0.06]" />

      <div className="space-y-4">
        <div className="h-4 w-32 rounded bg-surface-strong" />

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div>
            <div className="h-3 w-20 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div>
            <div className="h-3 w-24 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div>
            <div className="h-3 w-16 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div>
            <div className="h-3 w-16 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div>
            <div className="h-3 w-20 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div>
            <div className="h-3 w-12 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div>
            <div className="h-3 w-24 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
          <div>
            <div className="h-3 w-12 rounded bg-surface-card mb-2" />
            <div className="h-10 w-full rounded-lg bg-surface-2 border border-foreground/[0.06]" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default DrawerPlanSkeleton;
