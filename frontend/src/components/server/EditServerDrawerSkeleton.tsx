import React from 'react';

export function EditServerDrawerSkeleton() {
  return (
    <div className="flex-1 flex flex-col h-full w-full animate-in fade-in duration-300">
      <section>
        <div className="h-6 w-32 rounded bg-surface-strong animate-pulse" />
        <div className="mt-1.5 h-4 w-64 rounded bg-surface-card animate-pulse" />

        <div className="mb-2 mt-6 h-4 w-24 rounded bg-surface-card animate-pulse" />
        <div className="h-[42px] w-full rounded-lg border border-foreground/[0.06] bg-surface-2 animate-pulse" />
      </section>

      <section className="mt-8 border-t border-foreground/[0.06] pt-6">
        <div className="h-6 w-32 rounded bg-surface-strong animate-pulse" />
        <div className="mt-1 h-4 w-56 rounded bg-surface-card animate-pulse" />

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="relative group">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <div className="h-3.5 w-3.5 rounded bg-surface-card animate-pulse" />
                  <div className="h-4 w-20 rounded bg-surface-strong animate-pulse" />
                </div>
                <div className="h-3 w-16 rounded bg-surface-card animate-pulse" />
              </div>
              <div className="h-[42px] w-full rounded-lg border border-foreground/[0.06] bg-surface-2 animate-pulse" />
              <div className="mt-3 flex items-center justify-between w-full">
                <div className="flex items-center gap-3 w-full">
                  <div className="flex flex-1 gap-[2px]">
                    {Array.from({ length: 40 }).map((_, j) => (
                      <span key={j} className="h-3 flex-1 rounded-[2px] bg-surface-card animate-pulse" />
                    ))}
                  </div>
                  <div className="h-4 w-8 rounded bg-surface-strong animate-pulse" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default EditServerDrawerSkeleton;
