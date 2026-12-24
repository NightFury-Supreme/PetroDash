'use client';

import React from 'react';

export interface AdminStoreLedgerSkeletonProps {
  rows?: number;
}

export function AdminStoreLedgerSkeleton({ rows = 6 }: AdminStoreLedgerSkeletonProps) {
  const cols = 'lg:grid-cols-[1.3fr_1.5fr_1.2fr_100px_100px_110px_90px]';

  return (
    <div className="space-y-6 animate-in fade-in duration-300" aria-busy="true" aria-live="polite">
      {/* Header */}
      <div className="mt-8 mb-6 flex flex-col gap-1.5">
        <div className="h-6 w-36 bg-surface-strong rounded animate-pulse" />
        <div className="h-3 w-64 bg-surface-card rounded animate-pulse mt-0.5" />
      </div>

      {/* Search, Filters & Sort Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-[10px] mb-6">
        <div className="relative flex-1 h-[42px] flex items-center px-[13px] border border-line-subtle rounded-[7px] bg-surface-1 w-full">
          <div className="h-3.5 w-3.5 rounded bg-surface-card animate-pulse" />
          <div className="ml-2.5 h-3 w-48 bg-surface-card rounded animate-pulse" />
        </div>
        <div className="flex items-center gap-[7px] w-full sm:w-auto">
          <div className="h-[42px] w-[115px] rounded-lg bg-surface-1 border border-line-subtle px-3 flex items-center justify-between animate-pulse">
            <div className="h-3 w-14 rounded bg-surface-card" />
            <div className="h-3.5 w-3.5 rounded bg-surface-card" />
          </div>
          <div className="h-[42px] w-[180px] rounded-lg bg-surface-1 border border-line-subtle px-3 flex items-center justify-between animate-pulse">
            <div className="h-3 w-20 rounded bg-surface-card" />
            <div className="h-3.5 w-3.5 rounded bg-surface-card" />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="w-full">
        {/* Table Column Headers */}
        <div className={`hidden gap-4 ${cols} border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/30 lg:grid items-center`}>
          <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-16 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-14 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-12 bg-surface-card rounded animate-pulse" />
          <div className="h-2.5 w-10 bg-surface-card rounded animate-pulse ml-auto" />
        </div>

        {/* Table Rows */}
        <div className="divide-y divide-foreground/[0.06]">
          {Array.from({ length: rows }).map((_, index) => (
            <div
              key={index}
              className={`flex flex-col gap-4 px-5 py-5 transition hover:bg-foreground/[0.015] lg:grid ${cols} lg:items-center`}
            >
              {/* Order Info */}
              <div className="flex flex-col justify-center">
                <div className="h-3.5 w-32 bg-surface-strong rounded animate-pulse" />
                <div className="h-2.5 w-24 bg-surface-card rounded animate-pulse mt-1" />
              </div>

              {/* User (Avatar + Name + Email) */}
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface border border-foreground/[0.06] animate-pulse" />
                <div className="min-w-0 flex flex-col gap-1">
                  <div className="h-3 w-24 bg-surface-strong rounded animate-pulse" />
                  <div className="h-2.5 w-32 bg-surface-card rounded animate-pulse mt-0.5" />
                </div>
              </div>

              {/* Plan */}
              <div className="flex items-center gap-2">
                <div className="h-3.5 w-20 bg-surface-strong rounded animate-pulse" />
              </div>

              {/* Provider */}
              <div className="flex items-center">
                <div className="h-3.5 w-14 bg-surface rounded animate-pulse" />
              </div>

              {/* Amount */}
              <div className="flex items-center gap-1.5">
                <div className="h-4 w-16 bg-surface-strong rounded animate-pulse" />
              </div>

              {/* Status */}
              <div className="flex items-center">
                <div className="h-5 w-16 rounded-full bg-surface border border-foreground/[0.04] animate-pulse" />
              </div>

              {/* Action */}
              <div className="flex items-center gap-1.5 justify-end mt-2 lg:mt-0">
                <div className="w-7 h-7 rounded-md bg-foreground/[0.02] border border-foreground/[0.04] animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pagination Toolbar */}
      <div className="mt-5 flex items-center justify-between border-t border-foreground/[0.06] pt-5">
        <div className="h-3 w-32 bg-surface-card rounded animate-pulse" />
        <div className="flex items-center gap-1">
          <div className="w-8 h-8 rounded-md bg-surface-2 border border-foreground/[0.07] animate-pulse" />
          <div className="h-3 w-12 bg-surface-card rounded mx-2 animate-pulse" />
          <div className="w-8 h-8 rounded-md bg-surface-2 border border-foreground/[0.07] animate-pulse" />
        </div>
      </div>
    </div>
  );
}

export default AdminStoreLedgerSkeleton;

