import React from 'react';

export function GiftHeaderSkeleton() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0 space-y-2">
        <div className="h-7 bg-surface-strong rounded w-48 max-w-full animate-pulse" />
        <div className="h-4 bg-surface-card rounded w-64 max-w-full animate-pulse" />
      </div>
      <div className="h-8 w-[108px] shrink-0 self-start sm:self-auto bg-surface border border-foreground/[0.06] rounded-md animate-pulse" />
    </div>
  );
}

export default GiftHeaderSkeleton;
