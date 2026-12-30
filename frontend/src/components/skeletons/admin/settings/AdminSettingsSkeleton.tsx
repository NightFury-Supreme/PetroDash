import React from 'react';

export function AdminSettingsTabSkeleton({ rows = 4, hasAction = true }: { rows?: number; hasAction?: boolean } = {}) {
  return (
    <div className="space-y-6 animate-in fade-in duration-200" aria-busy="true">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div className="min-w-0 max-w-full">
            <div className="h-6 w-40 max-w-full bg-surface-strong rounded animate-pulse" />
            <div className="mt-2 h-4 w-56 max-w-full bg-surface-card rounded animate-pulse" />
          </div>
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="px-4 sm:px-5 py-4">
              <div className={`flex flex-col gap-3 md:grid md:gap-4 ${hasAction ? 'md:grid-cols-[minmax(250px,1fr)_1fr_150px]' : 'md:grid-cols-[minmax(250px,1fr)_1fr]'} md:items-start`}>
                <div className="flex items-start justify-between gap-3 md:contents">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center">
                      <div className="w-4 h-4 bg-surface-card rounded animate-pulse" />
                    </div>
                    <div className="min-w-0">
                      <div className="h-4 w-32 max-w-full bg-surface-strong rounded animate-pulse" />
                      <div className="mt-1.5 h-3.5 w-44 sm:w-64 max-w-full bg-surface-card rounded animate-pulse" />
                    </div>
                  </div>
                  {hasAction && (
                    <div className="h-8 w-14 shrink-0 rounded-lg bg-surface-card animate-pulse md:hidden" />
                  )}
                </div>

                <div className={`flex flex-col w-full justify-center ${hasAction ? 'ps-11 md:ps-0' : ''} md:items-end`}>
                  <div className="flex items-center md:justify-end md:h-9">
                    <div className={hasAction ? 'h-4 w-24 bg-surface-strong rounded animate-pulse' : 'h-[42px] w-full max-w-md rounded-lg bg-surface-card animate-pulse'} />
                  </div>
                </div>

                {hasAction && (
                  <div className="hidden md:flex items-center justify-end">
                    <div className="h-9 w-[62px] rounded-lg bg-surface-card animate-pulse" />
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

export function AdminSettingsSkeleton() {
  return (
    <div className="p-4 sm:p-6 space-y-5 sm:space-y-6" aria-busy="true">
      <div className="flex flex-col gap-2">
        <div className="h-7 w-48 max-w-full bg-surface-strong rounded animate-pulse" />
        <div className="h-4 w-64 max-w-full bg-surface-card rounded animate-pulse" />
      </div>

      <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 items-start">
        <aside className="w-full lg:w-48 shrink-0 pt-1">
          <div className="lg:sticky lg:top-6">
            <div className="mb-2 lg:mb-4">
              <div className="h-3.5 w-16 bg-surface-card rounded animate-pulse" />
            </div>
            <nav className="flex flex-row overflow-x-auto gap-1 pb-1.5 scrollbar-none lg:flex-col lg:overflow-visible lg:pb-0">
              {Array.from({ length: 9 }).map((_, i) => (
                <div
                  key={i}
                  className="flex shrink-0 lg:w-full items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2"
                >
                  <div className="w-4 h-4 shrink-0 bg-surface-card rounded animate-pulse" />
                  <div className="h-4 w-24 bg-surface-card rounded animate-pulse" />
                </div>
              ))}
            </nav>
          </div>
        </aside>

        <div className="flex-1 min-w-0 w-full space-y-5 sm:space-y-6 mt-1 lg:mt-8">
          <AdminSettingsTabSkeleton />
        </div>
      </div>
    </div>
  );
}

export default AdminSettingsSkeleton;
