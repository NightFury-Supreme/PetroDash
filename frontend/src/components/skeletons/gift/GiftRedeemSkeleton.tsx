import React from 'react';

export function GiftRedeemSkeleton() {
  return (
    <section className="border-y border-foreground/[0.06] divide-y divide-foreground/[0.06] md:divide-y-0 md:grid md:grid-cols-2">
      <div className="flex flex-col px-4 py-5 sm:p-6 md:border-e md:border-foreground/[0.06]">
        <div className="flex items-start gap-3 mb-4">
          <div className="h-4 w-4 mt-1 shrink-0 rounded bg-surface-card animate-pulse" />
          <div className="min-w-0 flex-1">
            <div className="h-4 bg-surface-strong rounded w-32 max-w-full animate-pulse mb-1.5" />
            <div className="h-3 bg-surface-card rounded w-64 max-w-full animate-pulse" />
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-2">
          <div className="relative flex-1 min-w-0">
            <div className="h-10 bg-surface-2 rounded-lg w-full animate-pulse border border-foreground/[0.06]" />
          </div>
          <div className="h-10 bg-surface border border-foreground/[0.06] rounded-lg w-full sm:w-24 shrink-0 animate-pulse" />
        </div>
      </div>

      <div className="flex flex-col justify-center px-4 py-5 sm:p-6 bg-foreground/[0.01]">
        <div className="h-[14px] w-24 bg-surface-card rounded animate-pulse mb-2" />
        <div className="space-y-2 mt-2">
          <div className="h-[14px] bg-surface-card rounded w-full animate-pulse" />
          <div className="h-[14px] bg-surface-card rounded w-full animate-pulse" />
          <div className="h-[14px] bg-surface-card rounded w-2/3 animate-pulse" />
        </div>
      </div>
    </section>
  );
}

export default GiftRedeemSkeleton;
