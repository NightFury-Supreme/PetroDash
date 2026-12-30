import React from 'react';

export function ShopSidebarSkeleton() {
  return (
    <aside className="w-full lg:w-48 shrink-0 pt-1">
      <div className="mb-2 lg:mb-4">
        <div className="h-3.5 bg-surface-card rounded w-16 animate-pulse" />
      </div>

      <nav className="flex flex-row overflow-x-auto scrollbar-none gap-1 pb-2 lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
        <div className="flex shrink-0 lg:w-full items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2 bg-surface">
          <div className="h-[17px] w-[17px] shrink-0 rounded bg-surface-strong animate-pulse" />
          <div className="h-3.5 bg-surface-strong rounded w-24 animate-pulse" />
        </div>
        <div className="flex shrink-0 lg:w-full items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2">
          <div className="h-[17px] w-[17px] shrink-0 rounded bg-surface-card animate-pulse" />
          <div className="h-3.5 bg-surface-card rounded w-16 animate-pulse" />
        </div>
      </nav>

      <div className="hidden lg:block mt-8 border-t border-foreground/[0.06] pt-6 space-y-2">
        <div className="h-3 bg-surface-card rounded w-full animate-pulse" />
        <div className="h-3 bg-surface-card rounded w-3/4 animate-pulse" />
      </div>
    </aside>
  );
}

export default ShopSidebarSkeleton;
