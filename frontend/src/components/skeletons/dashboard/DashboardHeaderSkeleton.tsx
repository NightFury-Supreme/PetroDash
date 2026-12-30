import React from "react";

export function DashboardHeaderSkeleton() {
  return (
    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 mb-6">
      <div className="min-w-0">
        <div className="w-48 max-w-full h-8 bg-surface rounded animate-pulse mb-1" />
        <div className="w-64 max-w-full h-4 bg-surface rounded animate-pulse" />
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="w-[116px] sm:w-[125px] h-8 sm:h-9 rounded-md bg-surface animate-pulse" />
        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md border border-foreground/[0.06] bg-surface animate-pulse shrink-0" />
      </div>
    </div>
  );
}

export default DashboardHeaderSkeleton;
