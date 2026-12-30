import React from 'react';
import OverviewSkeleton from './OverviewSkeleton';

export default function ProfileSkeleton() {
  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen" aria-busy="true">
      <div className="flex flex-col h-full space-y-6">
        <header>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="min-w-0 max-w-full">
              <div className="h-7 sm:h-8 w-48 max-w-full bg-surface-strong animate-pulse rounded" />
              <div className="h-4 w-64 max-w-full bg-surface-card animate-pulse rounded mt-1.5" />
            </div>
          </div>
        </header>

        <section className="border-b border-foreground/[0.06] pb-5 sm:pb-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
            <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-surface-card animate-pulse" />
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="h-5 w-32 max-w-full bg-surface-strong animate-pulse rounded" />
                  <div className="h-4 w-12 bg-surface-card animate-pulse rounded" />
                </div>
                <div className="h-4 w-24 max-w-full bg-surface-card animate-pulse rounded" />
                <div className="h-3.5 w-20 bg-surface-card animate-pulse rounded sm:hidden" />
              </div>
            </div>
            <div className="hidden sm:flex shrink-0 items-center gap-3">
              <div className="h-4 w-4 bg-surface-card animate-pulse rounded-full shrink-0" />
              <div className="flex flex-col">
                <div className="h-3 w-12 bg-surface-card animate-pulse rounded" />
                <div className="h-4 w-16 bg-surface-strong animate-pulse rounded mt-1" />
              </div>
            </div>
          </div>
        </section>

        <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 items-start">
          <aside className="w-full lg:w-48 shrink-0 pt-1">
            <div className="lg:sticky lg:top-6">
              <div className="mb-2 lg:mb-4">
                <div className="h-3 w-16 bg-surface-card animate-pulse rounded" />
              </div>
              <nav className="flex flex-row overflow-x-auto gap-1 pb-1.5 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex shrink-0 lg:w-full items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2">
                    <div className="h-4 w-4 bg-surface-card animate-pulse rounded shrink-0" />
                    <div className="h-4 w-24 bg-surface-card animate-pulse rounded" />
                  </div>
                ))}
              </nav>

              <div className="hidden lg:block mt-8 border-t border-foreground/[0.06] pt-6 mb-4">
                <div className="h-3 w-24 bg-surface-card animate-pulse rounded" />
              </div>
              <nav className="hidden lg:block space-y-1">
                <div className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2">
                  <div className="h-4 w-4 bg-surface-card animate-pulse rounded shrink-0" />
                  <div className="h-4 w-24 bg-surface-card animate-pulse rounded" />
                </div>
              </nav>
            </div>
          </aside>

          <div className="flex-1 min-w-0 w-full">
            <div className="space-y-6">
              <section>
                <div className="mb-5 flex items-end justify-between">
                  <div className="min-w-0 max-w-full">
                    <div className="h-7 w-24 max-w-full bg-surface-strong animate-pulse rounded" />
                    <div className="h-4 w-64 max-w-full bg-surface-card animate-pulse rounded mt-1.5" />
                  </div>
                </div>

                <OverviewSkeleton />
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
