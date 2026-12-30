'use client';

import React from 'react';
import { Skeleton, SkeletonStrong } from '@/components/skeletons/primitives';

const TOC_WIDTHS = ['w-36', 'w-40', 'w-28', 'w-44', 'w-32', 'w-40', 'w-36', 'w-32'];

export function LegalDocumentSkeleton() {
  return (
    <div className="flex flex-col gap-12 lg:flex-row" aria-busy="true">
      <aside className="hidden w-56 shrink-0 lg:block">
        <div className="sticky top-24">
          <Skeleton className="mb-3.5 h-2.5 w-20" />
          <div className="space-y-2.5 border-s border-foreground/[0.06] ps-3.5">
            {TOC_WIDTHS.map((width, idx) => (
              <div key={idx} className="py-0.5">
                {idx === 0 ? (
                  <SkeletonStrong className={`h-3 ${width}`} />
                ) : (
                  <Skeleton className={`h-3 ${width}`} />
                )}
              </div>
            ))}
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1 max-w-[68ch]">
        <div className="mb-8 space-y-2 rounded-e-md border-s-2 border-foreground/15 bg-foreground/[0.02] px-4 py-3.5">
          <Skeleton className="h-3.5 w-11/12" />
          <Skeleton className="h-3.5 w-3/4" />
        </div>

        <section>
          <div className="border-b border-foreground/[0.06] pb-2.5">
            <SkeletonStrong className="h-5 w-48" />
          </div>
          <div className="mt-4 space-y-2.5">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-11/12" />
            <Skeleton className="h-3.5 w-2/3" />
          </div>
        </section>

        <section className="mt-10">
          <div className="border-b border-foreground/[0.06] pb-2.5">
            <SkeletonStrong className="h-5 w-44" />
          </div>
          <div className="mt-4 space-y-3 ps-1">
            {['w-10/12', 'w-full', 'w-11/12', 'w-4/5'].map((width, idx) => (
              <div key={idx} className="flex items-center gap-3">
                <Skeleton className="h-1.5 w-1.5 shrink-0 rounded-full" />
                <Skeleton className={`h-3.5 ${width}`} />
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <div className="border-b border-foreground/[0.06] pb-2.5">
            <SkeletonStrong className="h-5 w-40" />
          </div>
          <div className="mt-5 overflow-hidden rounded-lg border border-foreground/[0.07]">
            <div className="grid grid-cols-[150px_1fr] gap-4 border-b border-foreground/[0.07] bg-foreground/[0.025] px-4 py-3">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-28" />
            </div>
            <div className="divide-y divide-foreground/[0.05]">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="grid grid-cols-[150px_1fr] items-center gap-4 px-4 py-3.5">
                  <SkeletonStrong className="h-3.5 w-28" />
                  <div className="space-y-2">
                    <Skeleton className="h-3 w-full" />
                    {row % 2 === 0 && <Skeleton className="h-3 w-2/3" />}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mt-10">
          <div className="border-b border-foreground/[0.06] pb-2.5">
            <SkeletonStrong className="h-5 w-52" />
          </div>
          <div className="mt-4 space-y-2.5">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-5/6" />
          </div>
        </section>

        <section className="mt-12 border-t border-foreground/[0.08] pt-7">
          <Skeleton className="h-2.5 w-28" />
          <div className="mt-3 space-y-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-11/12" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </section>
      </div>
    </div>
  );
}

export default LegalDocumentSkeleton;
