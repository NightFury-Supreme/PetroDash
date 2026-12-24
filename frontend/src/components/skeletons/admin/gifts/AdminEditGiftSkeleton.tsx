import React from 'react';

export default function AdminEditGiftSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <div className="flex items-center gap-1.5 mb-2">
            <div className="h-3 w-16 bg-surface-card rounded" />
          </div>
          <div className="h-[42px] w-full bg-surface-2 rounded-lg border border-foreground/[0.06]" />
        </div>

        <div className="col-span-2">
          <div className="flex items-center gap-1.5 mb-2">
            <div className="h-3 w-24 bg-surface-card rounded" />
          </div>
          <div className="h-[42px] w-full bg-surface-2 rounded-lg border border-foreground/[0.06]" />
        </div>

        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <div className="h-3 w-24 bg-surface-card rounded" />
          </div>
          <div className="h-[42px] w-full bg-surface-2 rounded-lg border border-foreground/[0.06]" />
        </div>

        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <div className="h-3 w-16 bg-surface-card rounded" />
          </div>
          <div className="h-[42px] w-full bg-surface-2 rounded-lg border border-foreground/[0.06]" />
        </div>

        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <div className="h-3 w-20 bg-surface-card rounded" />
          </div>
          <div className="h-[42px] w-full bg-surface-2 rounded-lg border border-foreground/[0.06]" />
          <div className="h-2.5 w-32 bg-surface-card rounded mt-1" />
        </div>

        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <div className="h-3 w-20 bg-surface-card rounded" />
          </div>
          <div className="h-[42px] w-full bg-surface-2 rounded-lg border border-foreground/[0.06]" />
          <div className="h-2.5 w-32 bg-surface-card rounded mt-1" />
        </div>
      </div>

      <hr className="border-foreground/[0.06]" />

      <div>
        <div className="h-4 w-20 bg-surface-strong rounded mb-4" />
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <div className="flex items-center gap-1.5 mb-2">
              <div className="h-3 w-16 bg-surface-card rounded" />
            </div>
            <div className="h-[42px] w-full bg-surface-2 rounded-lg border border-foreground/[0.06]" />
          </div>

          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i}>
              <div className="flex items-center gap-1.5 mb-2">
                <div className="h-3 w-20 bg-surface-card rounded" />
              </div>
              <div className="h-[42px] w-full bg-surface-2 rounded-lg border border-foreground/[0.06]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
