import React from 'react';

export function EarnSkeleton() {
  const taskCols = 'lg:grid-cols-[2fr_120px_110px_120px_180px]';
  const communityCols = 'lg:grid-cols-[2fr_140px_260px]';

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans" aria-busy="true" aria-live="polite">
      <div className="flex flex-col space-y-6 sm:space-y-8">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <div className="h-7 w-28 bg-surface-strong rounded animate-pulse" />
            <div className="mt-2 h-4 w-72 max-w-full bg-surface-card rounded animate-pulse" />
          </div>
          <div className="flex items-center justify-between gap-3 border-y border-foreground/[0.06] py-3 sm:shrink-0 sm:justify-start sm:gap-2.5 sm:border-y-0 sm:border-s sm:border-foreground/[0.08] sm:py-0 sm:ps-5">
            <div className="flex items-center gap-2 sm:hidden">
              <div className="h-4 w-4 rounded-full bg-surface-card animate-pulse" />
              <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
            </div>
            <div className="hidden h-4 w-4 rounded-full bg-surface-card animate-pulse sm:block" />
            <div className="space-y-1.5">
              <div className="hidden h-2 w-12 bg-surface-card rounded animate-pulse sm:block" />
              <div className="h-4 w-24 bg-surface-strong rounded animate-pulse" />
            </div>
          </div>
        </header>

        <section>
          <div className="mb-3 sm:mb-4 space-y-1.5">
            <div className="h-4 w-36 bg-surface-strong rounded animate-pulse" />
            <div className="h-3 w-64 max-w-full bg-surface-card rounded animate-pulse" />
          </div>
          <div className={`hidden gap-4 lg:grid ${taskCols} border-b border-foreground/[0.06] px-4 sm:px-5 pb-3`}>
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse ms-auto" />
          </div>
          <div className={`flex flex-col gap-3 px-4 py-4 sm:px-5 border-y border-foreground/[0.06] lg:border-t-0 lg:grid lg:gap-4 ${taskCols} lg:items-center`}>
            <div className="flex items-start justify-between gap-3 lg:contents">
              <div className="flex min-w-0 items-start gap-3 lg:items-center">
                <div className="h-7 w-7 rounded-full bg-surface-card animate-pulse shrink-0" />
                <div className="min-w-0 space-y-1.5">
                  <div className="h-4 w-28 bg-surface-strong rounded animate-pulse" />
                  <div className="h-3 w-44 max-w-full bg-surface-card rounded animate-pulse" />
                </div>
              </div>
              <div className="h-4 w-16 shrink-0 bg-surface-strong rounded animate-pulse lg:hidden" />
            </div>
            <div className="hidden h-4 w-16 bg-surface-strong rounded animate-pulse lg:block" />
            <div className="grid grid-cols-2 gap-4 ps-11 lg:contents lg:ps-0">
              <div className="space-y-1">
                <div className="h-2 w-14 bg-surface-card rounded animate-pulse lg:hidden" />
                <div className="h-4 w-12 bg-surface-card rounded animate-pulse" />
              </div>
              <div className="space-y-1">
                <div className="h-2 w-14 bg-surface-card rounded animate-pulse lg:hidden" />
                <div className="h-4 w-12 bg-surface-card rounded animate-pulse" />
              </div>
            </div>
            <div className="flex justify-end">
              <div className="h-8 w-20 bg-surface-card rounded-md animate-pulse" />
            </div>
          </div>
        </section>

        <section>
          <div className="mb-3 sm:mb-4 space-y-1.5">
            <div className="h-4 w-40 bg-surface-strong rounded animate-pulse" />
            <div className="h-3 w-72 max-w-full bg-surface-card rounded animate-pulse" />
          </div>
          <div className={`hidden gap-4 lg:grid ${communityCols} border-b border-foreground/[0.06] px-4 sm:px-5 pb-3`}>
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse ms-auto" />
          </div>
          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
            {[0, 1].map((i) => (
              <div key={i} className={`flex flex-col gap-3 px-4 py-4 sm:px-5 lg:grid lg:gap-4 ${communityCols} lg:items-center`}>
                <div className="flex items-start justify-between gap-3 lg:contents">
                  <div className="flex min-w-0 items-start gap-3 lg:items-center">
                    <div className="h-7 w-7 rounded-full bg-surface-card animate-pulse shrink-0" />
                    <div className="min-w-0 space-y-1.5">
                      <div className="h-4 w-32 bg-surface-strong rounded animate-pulse" />
                      <div className="h-3 w-48 max-w-full bg-surface-card rounded animate-pulse" />
                    </div>
                  </div>
                  <div className="h-4 w-16 shrink-0 bg-surface-strong rounded animate-pulse lg:hidden" />
                </div>
                <div className="hidden h-4 w-16 bg-surface-strong rounded animate-pulse lg:block" />
                <div className="flex justify-end gap-2">
                  <div className="h-8 w-24 bg-surface-card rounded-md animate-pulse" />
                  <div className="h-8 w-28 bg-surface-card rounded-md animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export default EarnSkeleton;
