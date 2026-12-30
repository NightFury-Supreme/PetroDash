import React from 'react';

export function AdminTicketDetailSkeleton() {
  return (
    <div className="relative flex-1 min-h-0 bg-background">
      <div className="absolute inset-0 flex flex-col overflow-hidden px-4 pt-4 sm:px-6 sm:pt-6">
        <div className="flex h-full min-h-0 flex-col space-y-4 sm:space-y-6">
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-foreground/[0.06] pb-4 sm:pb-6">
            <div className="min-w-0 max-w-full">
              <div className="h-7 sm:h-8 w-52 sm:w-64 max-w-full rounded bg-surface-strong animate-pulse" />
              <div className="mt-1 h-4 w-36 max-w-full rounded bg-surface-card animate-pulse" />
            </div>
            <div className="lg:hidden h-8 w-8 shrink-0 rounded-lg bg-surface-card/40 animate-pulse" />
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-6 lg:flex-row lg:gap-8 items-stretch">
            <div className="flex min-h-0 w-full flex-1 flex-col min-w-0">
              <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto px-0 py-3 sm:p-6">
                  <div className="mb-4">
                    <div className="flex flex-col gap-6">
                      <div className="flex w-full min-w-0 justify-start">
                        <div className="flex max-w-[80%] min-w-0 flex-col items-start">
                          <div className="mb-1.5 flex items-center gap-2.5">
                            <div className="h-7 w-7 shrink-0 rounded-full bg-surface border border-foreground/[0.06] animate-pulse" />
                            <div className="flex items-center gap-2">
                              <div className="h-4 w-12 rounded bg-surface border border-foreground/[0.06] animate-pulse" />
                              <div className="h-1 w-1 rounded-full bg-foreground/20" />
                              <div className="h-4 w-24 rounded bg-surface-strong animate-pulse" />
                            </div>
                          </div>
                          <div className="rounded-2xl rounded-tl-sm bg-surface-5 border border-foreground/[0.06] h-14 min-w-[200px] w-[340px] max-w-full animate-pulse" />
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-3 w-16 rounded bg-surface-card animate-pulse" />
                          </div>
                        </div>
                      </div>

                      <div className="flex w-full min-w-0 justify-end">
                        <div className="flex max-w-[80%] min-w-0 flex-col items-end">
                          <div className="mb-1.5 flex items-center gap-2.5 flex-row-reverse">
                            <div className="h-7 w-7 shrink-0 rounded-full bg-surface border border-foreground/[0.06] animate-pulse" />
                            <div className="h-4 w-20 rounded bg-surface-strong animate-pulse" />
                          </div>
                          <div className="rounded-2xl rounded-tr-sm bg-surface-5 border border-foreground/[0.06] h-16 min-w-[220px] w-[420px] max-w-full animate-pulse" />
                          <div className="mt-1.5 flex items-center justify-end gap-2">
                            <div className="h-3 w-16 rounded bg-surface-card animate-pulse" />
                          </div>
                        </div>
                      </div>

                      <div className="flex w-full min-w-0 justify-start">
                        <div className="flex max-w-[80%] min-w-0 flex-col items-start">
                          <div className="mb-1.5 flex items-center gap-2.5">
                            <div className="h-7 w-7 shrink-0 rounded-full bg-surface border border-foreground/[0.06] animate-pulse" />
                            <div className="flex items-center gap-2">
                              <div className="h-4 w-12 rounded bg-surface border border-foreground/[0.06] animate-pulse" />
                              <div className="h-1 w-1 rounded-full bg-foreground/20" />
                              <div className="h-4 w-24 rounded bg-surface-strong animate-pulse" />
                            </div>
                          </div>
                          <div className="rounded-2xl rounded-tl-sm bg-surface-5 border border-foreground/[0.06] h-12 min-w-[180px] w-[260px] max-w-full animate-pulse" />
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-3 w-16 rounded bg-surface-card animate-pulse" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="w-full shrink-0 px-0 pb-4 pt-2 sm:px-6 sm:pb-3 lg:pt-0">
                  <div className="relative flex items-end gap-2 sm:gap-3 rounded-[24px] bg-surface-2 border border-foreground/[0.06] ps-4 sm:ps-5 pe-2.5 sm:pe-3 py-2 sm:py-2.5">
                    <div className="flex flex-1 min-w-0 flex-col justify-end pt-1">
                      <div className="py-2 ps-1 min-h-[36px] flex items-center">
                        <div className="h-4 w-48 max-w-full rounded bg-surface-strong animate-pulse" />
                      </div>
                      <div className="flex items-center justify-between pb-1.5 pe-2">
                        <div className="h-3.5 w-20 rounded-full bg-surface-card animate-pulse" />
                        <div className="h-2.5 w-12 rounded bg-surface-card animate-pulse" />
                      </div>
                    </div>
                    <div className="flex shrink-0 items-end mb-0.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-surface border border-foreground/[0.06] animate-pulse" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="hidden lg:block lg:w-[320px] xl:w-[380px] shrink-0 overflow-y-auto min-h-0 pe-2">
              <aside className="flex w-full flex-col bg-background p-0 sm:p-2 lg:p-4">
                <div>
                  <div className="mb-4 sm:mb-5 h-5 w-20 rounded bg-surface-strong animate-pulse" />
                  <div className="flex flex-col gap-5">
                    <div className="grid grid-cols-2 lg:grid-cols-1 gap-3 lg:gap-5 border-b border-foreground/[0.06] pb-4">
                      <div className="min-w-0 lg:border-b lg:border-foreground/[0.06] lg:pb-4">
                        <div className="h-3.5 w-14 rounded bg-surface-card animate-pulse mb-2 lg:mb-3" />
                        <div className="flex h-9 w-full items-center justify-between rounded-md bg-surface-2 border border-foreground/[0.06] px-3">
                          <div className="h-3.5 w-16 rounded bg-surface-strong animate-pulse" />
                          <div className="h-2.5 w-2.5 rounded bg-surface-card animate-pulse" />
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="h-3.5 w-12 rounded bg-surface-card animate-pulse mb-2 lg:mb-3" />
                        <div className="flex h-9 w-full items-center justify-between rounded-md bg-surface-2 border border-foreground/[0.06] px-3">
                          <div className="h-3.5 w-16 rounded bg-surface-strong animate-pulse" />
                          <div className="h-2.5 w-2.5 rounded bg-surface-card animate-pulse" />
                        </div>
                      </div>
                    </div>

                    <div className="border-b border-foreground/[0.06] pb-4 flex flex-col gap-3">
                      {[
                        { lw: 'w-16', vw: 'w-16' },
                        { lw: 'w-20', vw: 'w-20' },
                        { lw: 'w-12', vw: 'w-20' },
                        { lw: 'w-14', vw: 'w-24' },
                        { lw: 'w-16', vw: 'w-24' },
                        { lw: 'w-16', vw: 'w-24' },
                      ].map((row, idx) => (
                        <div key={idx} className="flex justify-between items-center text-sm">
                          <div className={`h-4 ${row.lw} rounded bg-surface-card animate-pulse`} />
                          <div className={`h-4 ${row.vw} rounded bg-surface-strong animate-pulse`} />
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap lg:flex-col gap-2">
                      <div className="h-[34px] flex-1 lg:w-full rounded-lg border border-foreground/[0.06] bg-surface animate-pulse" />
                      <div className="h-[34px] flex-1 lg:w-full rounded-lg border border-foreground/[0.06] bg-surface animate-pulse" />
                      <div className="h-[34px] flex-1 lg:w-full rounded-lg border border-foreground/[0.06] bg-surface animate-pulse" />
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
