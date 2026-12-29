import React from 'react';

export function EarnSkeleton() {
  const taskCols = 'lg:grid-cols-[2fr_120px_110px_120px_180px]';
  const communityCols = 'lg:grid-cols-[2fr_140px_260px]';

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans" aria-busy="true" aria-live="polite">
      <div className="flex flex-col space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="h-7 w-28 bg-surface-strong rounded animate-pulse" />
            <div className="mt-2 h-4 w-72 bg-surface-card rounded animate-pulse" />
          </div>
          <div className="flex items-center gap-2 sm:border-s border-foreground/[0.08] sm:ps-5">
            <div className="h-4 w-4 rounded-full bg-surface-card animate-pulse" />
            <div className="space-y-1.5">
              <div className="h-2 w-12 bg-surface-card rounded animate-pulse" />
              <div className="h-4 w-24 bg-surface-strong rounded animate-pulse" />
            </div>
          </div>
        </header>

        <section>
          <div className="mb-4 space-y-1.5">
            <div className="h-4 w-36 bg-surface-strong rounded animate-pulse" />
            <div className="h-3 w-64 bg-surface-card rounded animate-pulse" />
          </div>
          <div className={`hidden gap-4 lg:grid ${taskCols} border-b border-foreground/[0.06] px-5 pb-3`}>
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse ms-auto" />
          </div>
          <div className={`grid grid-cols-1 gap-4 px-5 py-4 border-b border-foreground/[0.06] ${taskCols} lg:items-center`}>
            <div className="flex items-center gap-3">
              <div className="h-7 w-7 rounded-full bg-surface-card animate-pulse shrink-0" />
              <div className="space-y-1.5">
                <div className="h-4 w-28 bg-surface-strong rounded animate-pulse" />
                <div className="h-3 w-44 bg-surface-card rounded animate-pulse" />
              </div>
            </div>
            <div className="h-4 w-16 bg-surface-strong rounded animate-pulse" />
            <div className="h-4 w-12 bg-surface-card rounded animate-pulse" />
            <div className="h-4 w-12 bg-surface-card rounded animate-pulse" />
            <div className="h-7 w-20 bg-surface-card rounded-md animate-pulse lg:ms-auto" />
          </div>
        </section>

        <section>
          <div className="mb-4 space-y-1.5">
            <div className="h-4 w-40 bg-surface-strong rounded animate-pulse" />
            <div className="h-3 w-72 bg-surface-card rounded animate-pulse" />
          </div>
          <div className={`hidden gap-4 lg:grid ${communityCols} border-b border-foreground/[0.06] px-5 pb-3`}>
            <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
            <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse ms-auto" />
          </div>
          <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
            {[0, 1].map((i) => (
              <div key={i} className={`grid grid-cols-1 gap-4 px-5 py-4 ${communityCols} lg:items-center`}>
                <div className="flex items-center gap-3">
                  <div className="h-7 w-7 rounded-full bg-surface-card animate-pulse shrink-0" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-32 bg-surface-strong rounded animate-pulse" />
                    <div className="h-3 w-48 bg-surface-card rounded animate-pulse" />
                  </div>
                </div>
                <div className="h-4 w-16 bg-surface-strong rounded animate-pulse" />
                <div className="flex lg:justify-end gap-2">
                  <div className="h-7 w-24 bg-surface-card rounded-md animate-pulse" />
                  <div className="h-7 w-28 bg-surface-card rounded-md animate-pulse" />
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
