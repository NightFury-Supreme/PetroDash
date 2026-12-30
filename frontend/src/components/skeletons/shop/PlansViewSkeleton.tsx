import React from 'react';

export function PlansViewSkeleton() {
  return (
    <div className="w-full bg-background text-foreground animate-pulse" aria-busy="true">
      <section className="mt-2 lg:mt-8">
        <div className="space-y-1.5">
          <div className="h-5 w-32 rounded bg-surface-strong" />
          <div className="h-3 w-48 rounded bg-surface-card" />
        </div>

        <div className="mt-5 space-y-8">
          <div className="w-full">
            <div className="mb-3 h-3 w-28 rounded bg-surface-card" />
            <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
              {Array.from({ length: 3 }).map((_, i) => (
                <article key={i} className="flex flex-col gap-4 py-5">
                  <div className="flex w-full flex-col gap-4 px-4 sm:gap-5 sm:px-5 xl:flex-row xl:items-center">
                    <div className="flex min-w-0 items-start gap-3 xl:w-[230px] xl:shrink-0">
                      <div className="mt-0.5 h-4 w-4 shrink-0 rounded bg-surface-card" />
                      <div className="min-w-0 space-y-1.5">
                        <div className="h-3.5 w-24 rounded bg-surface-strong" />
                        <div className="h-3 w-36 rounded bg-surface-card" />
                      </div>
                    </div>

                    <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 xl:min-w-0">
                      {Array.from({ length: 4 }).map((_, j) => (
                        <div key={j} className="flex items-center gap-2.5">
                          <div className="h-3.5 w-3.5 shrink-0 rounded bg-surface-card" />
                          <div className="min-w-0 space-y-1">
                            <div className="h-2.5 w-10 rounded bg-surface-card" />
                            <div className="h-3 w-14 rounded bg-surface-strong" />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-foreground/[0.06] pt-4 sm:gap-6 sm:justify-end xl:border-s xl:border-t-0 xl:ps-6 xl:pt-0">
                      <div className="space-y-1.5">
                        <div className="h-2.5 w-10 rounded bg-surface-card" />
                        <div className="h-5 w-16 rounded bg-surface-strong" />
                        <div className="h-2.5 w-14 rounded bg-surface-card" />
                      </div>
                      <div className="h-9 w-24 shrink-0 rounded-lg bg-surface-card" />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mt-10">
        <div className="space-y-1.5">
          <div className="h-5 w-24 rounded bg-surface-strong" />
          <div className="h-3 w-56 rounded bg-surface-card" />
        </div>

        <div className="mt-4 w-full">
          <div className="hidden gap-4 border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 lg:grid lg:grid-cols-[minmax(190px,1.3fr)_minmax(260px,1.8fr)_110px_150px_110px]">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className={`h-2.5 w-14 rounded bg-surface-card ${i === 4 ? 'ms-auto' : ''}`} />
            ))}
          </div>
          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
            {Array.from({ length: 2 }).map((_, i) => (
              <div
                key={i}
                className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:grid lg:gap-4 lg:grid-cols-[minmax(190px,1.3fr)_minmax(260px,1.8fr)_110px_150px_110px] lg:items-center"
              >
                <div className="flex items-start justify-between gap-3 lg:contents">
                  <div className="flex items-center gap-2.5 lg:gap-3">
                    <div className="h-4 w-4 shrink-0 rounded bg-surface-card" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-24 rounded bg-surface-strong" />
                      <div className="h-2.5 w-20 rounded bg-surface-card" />
                    </div>
                  </div>
                  <div className="h-4 w-16 rounded bg-surface-card lg:hidden" />
                </div>
                <div className="h-3.5 w-44 max-w-full rounded bg-surface-card" />
                <div className="grid grid-cols-2 gap-4 lg:contents">
                  <div className="space-y-1">
                    <div className="h-2 w-12 rounded bg-surface-card lg:hidden" />
                    <div className="h-3.5 w-8 rounded bg-surface-card" />
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 w-16 rounded bg-surface-card lg:hidden" />
                    <div className="h-3.5 w-24 rounded bg-surface-card" />
                  </div>
                </div>
                <div className="hidden lg:block h-4 w-16 rounded bg-surface-card lg:ms-auto" />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default PlansViewSkeleton;
