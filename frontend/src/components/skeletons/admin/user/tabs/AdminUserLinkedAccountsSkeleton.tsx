'use client';

import React from 'react';

export function AdminUserLinkedAccountsSkeleton() {
  return (
    <div className="space-y-6 animate-in fade-in duration-200" aria-busy="true" aria-live="polite">
      <section>
        <div className="mb-5">
          <div className="h-7 w-40 rounded bg-surface-strong animate-pulse" />
          <div className="mt-2 h-4 w-72 max-w-full rounded bg-surface-card animate-pulse" />
        </div>

        <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
          {[0, 1].map((i) => (
            <div key={i} className="px-5 py-4">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="h-8 w-8 shrink-0 rounded-md bg-surface-card animate-pulse" />
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <div className="h-4 w-16 rounded bg-surface-strong animate-pulse" />
                      <div className="h-3.5 w-16 rounded bg-surface-card animate-pulse" />
                    </div>
                    <div className="h-3 w-44 rounded bg-surface-card animate-pulse" />
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 md:shrink-0">
                  <div className="h-8 w-8 rounded-md bg-surface-card animate-pulse" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default AdminUserLinkedAccountsSkeleton;
