import React from 'react';

export function CredentialRowSkeleton() {
  return (
    <div className="flex flex-col gap-2.5 md:grid md:grid-cols-[minmax(240px,1fr)_minmax(0,1fr)_180px] items-start md:items-center md:gap-4 px-4 sm:px-5 py-4">
      <div className="flex items-start md:items-center gap-3 w-full min-w-0">
        <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center">
          <div className="h-4 w-4 rounded bg-surface-card animate-pulse" />
        </div>
        <div className="min-w-0 space-y-1.5">
          <div className="h-4 w-24 max-w-full rounded bg-surface-strong animate-pulse" />
          <div className="h-3.5 w-44 sm:w-52 max-w-full rounded bg-surface-card animate-pulse" />
        </div>
      </div>

      <div className="flex items-center w-full min-w-0 ps-11 md:ps-0">
        <div className="h-3.5 w-44 max-w-full rounded bg-surface-strong animate-pulse" />
      </div>

      <div className="flex items-center justify-end w-full ps-11 md:ps-0">
        <div className="h-8 w-[72px] rounded-md bg-surface-card animate-pulse" />
      </div>
    </div>
  );
}

export function PanelSkeleton() {
  return (
    <div className="flex flex-col h-full space-y-5 sm:space-y-6" aria-busy="true">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div className="min-w-0 max-w-full">
            <div className="h-7 sm:h-8 w-40 max-w-full bg-surface-strong animate-pulse rounded mb-1.5" />
            <div className="h-4 w-64 max-w-full bg-surface-card animate-pulse rounded" />
          </div>
        </div>

        <div className="hidden grid-cols-[minmax(240px,1fr)_minmax(0,1fr)_180px] gap-4 items-center border-b border-foreground/[0.06] px-5 pb-3 md:grid">
          <div className="h-2.5 w-16 bg-surface-card animate-pulse rounded" />
          <div className="h-2.5 w-16 bg-surface-card animate-pulse rounded" />
          <div className="flex justify-end">
            <div className="h-2.5 w-12 bg-surface-card animate-pulse rounded" />
          </div>
        </div>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
          <CredentialRowSkeleton />
          <CredentialRowSkeleton />
          <CredentialRowSkeleton />
        </div>
      </section>
    </div>
  );
}

export default PanelSkeleton;
