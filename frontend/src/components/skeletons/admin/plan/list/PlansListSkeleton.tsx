import React from 'react';

export function PlansListSkeleton() {
  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="mt-8 mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="h-6 w-16 bg-surface-strong rounded animate-pulse" />
          <div className="h-3 w-64 bg-surface-card rounded animate-pulse mt-0.5" />
        </div>
        <div className="flex items-center shrink-0">
          <div className="h-[30px] w-32 bg-surface border border-foreground/[0.06] rounded-md animate-pulse" />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-[10px] mb-6">
        <div className="relative w-full shrink-0 sm:flex-1 sm:shrink h-[42px] flex items-center px-[13px] border border-foreground/[0.06] rounded-[7px] bg-surface-2">
          <div className="h-4 w-4 rounded-full bg-surface-card animate-pulse" />
          <div className="ms-2 h-3 w-48 bg-surface-card rounded animate-pulse" />
        </div>
        <div className="flex items-center gap-[7px] w-full sm:w-auto">
          <div className="h-[42px] w-[100px] rounded-md bg-surface animate-pulse border border-foreground/[0.06]" />
        </div>
      </div>

      <div className="w-full space-y-10">
        <div className="w-full">
          <div className="mb-4 px-2 h-7 w-32 bg-surface-strong rounded animate-pulse" />

          <div className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
            {Array.from({ length: 3 }).map((_, index) => (
              <article key={index} className="group relative flex flex-col gap-5 py-5 transition hover:bg-foreground/[0.015]">
                <div className="flex w-full flex-col gap-6 px-5 xl:flex-row xl:items-center">
                  <div className="flex min-w-0 items-center gap-3 xl:w-[210px] xl:shrink-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-foreground/[0.06] bg-surface animate-pulse" />
                    <div className="min-w-0 flex flex-col gap-1.5">
                      <div className="h-4 w-24 bg-surface-strong rounded animate-pulse" />
                      <div className="h-3 w-32 bg-surface-card rounded animate-pulse mt-0.5" />
                    </div>
                  </div>

                  <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-4 xl:min-w-0">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <div className="h-8 w-8 shrink-0 rounded-full bg-surface border border-foreground/[0.06] animate-pulse" />
                        <div className="min-w-0 flex flex-col gap-1.5">
                          <div className="h-2 w-10 bg-surface-card rounded animate-pulse" />
                          <div className="h-3 w-12 bg-surface-strong rounded animate-pulse mt-0.5" />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 sm:gap-6 border-t border-foreground/[0.06] pt-5 sm:justify-end xl:border-s xl:border-t-0 xl:ps-7 xl:pt-0">
                    <div className="text-start flex flex-col gap-1.5">
                      <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
                      <div className="flex items-baseline gap-1 mt-1">
                        <div className="h-3 w-4 bg-surface-card rounded animate-pulse" />
                        <div className="h-5 w-10 bg-surface-strong rounded animate-pulse" />
                        <div className="h-3 w-8 bg-surface-card rounded animate-pulse" />
                      </div>
                    </div>
                    <div className="h-[38px] w-[100px] bg-surface rounded-lg animate-pulse border border-foreground/[0.06]" />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default PlansListSkeleton;
