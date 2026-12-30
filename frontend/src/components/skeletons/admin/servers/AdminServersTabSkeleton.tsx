'use client';

import React from 'react';
import { useTranslations } from 'next-intl';

interface AdminServersTabSkeletonProps {
  rows?: number;
}

export function AdminServersTabSkeleton({ rows = 6 }: AdminServersTabSkeletonProps) {
  const t = useTranslations('admin.servers');
  const cols = 'lg:grid-cols-[1.4fr_1.4fr_1fr_1fr_120px_72px_88px_94px_172px]';

  return (
    <div className="w-full animate-in fade-in duration-200" aria-busy="true" aria-live="polite">
      <div className={`hidden gap-4 lg:grid ${cols} border-b border-foreground/[0.06] px-5 pb-3 text-[10px] font-medium uppercase tracking-[0.12em] text-fg-faint`}>
        <span>{t('serverName')}</span>
        <span>{t('owner')}</span>
        <span>{t('node')}</span>
        <span>{t('egg')}</span>
        <span>{t('status')}</span>
        <span>{t('cpu')}</span>
        <span>{t('ram')}</span>
        <span>{t('disk')}</span>
        <span className="text-end">{t('actions')}</span>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className={`flex flex-col gap-3 px-4 py-5 sm:px-5 lg:grid ${cols} lg:gap-4 lg:py-4 lg:items-center`}>
            <div className="flex items-start justify-between gap-3 lg:block min-w-0">
              <div className="min-w-0 space-y-1.5">
                <div className="h-4 w-32 bg-surface-strong rounded animate-pulse" />
                <div className="hidden lg:block h-2.5 w-28 bg-surface-card rounded animate-pulse" />
              </div>
              <div className="h-4 w-16 shrink-0 rounded bg-surface-strong animate-pulse lg:hidden" />
            </div>

            <div className="min-w-0 flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-surface-strong animate-pulse shrink-0" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="h-3.5 w-20 bg-surface-strong rounded animate-pulse" />
                <div className="hidden lg:block h-2.5 w-28 bg-surface-card rounded animate-pulse" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 lg:contents">
              <div className="flex items-center gap-1.5">
                <div className="w-4 h-3 bg-surface-card rounded-[2px] animate-pulse shrink-0" />
                <div className="h-3.5 w-20 bg-surface-strong rounded animate-pulse" />
              </div>

              <div className="flex items-center gap-1.5">
                <div className="w-4 h-4 bg-surface-card rounded animate-pulse shrink-0" />
                <div className="h-3.5 w-20 bg-surface-strong rounded animate-pulse" />
              </div>

              <div className="hidden lg:block">
                <div className="h-4 w-16 bg-surface-strong rounded animate-pulse" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-1.5 lg:contents lg:pt-0">
              <div className="space-y-1">
                <div className="h-2 w-8 rounded bg-surface-card animate-pulse lg:hidden" />
                <div className="h-3.5 w-10 bg-surface-strong rounded animate-pulse" />
              </div>
              <div className="space-y-1">
                <div className="h-2 w-10 rounded bg-surface-card animate-pulse lg:hidden" />
                <div className="h-3.5 w-14 bg-surface-strong rounded animate-pulse" />
              </div>
              <div className="space-y-1">
                <div className="h-2 w-8 rounded bg-surface-card animate-pulse lg:hidden" />
                <div className="h-3.5 w-16 bg-surface-strong rounded animate-pulse" />
              </div>
            </div>

            <div className="flex justify-end gap-1.5 pt-1 lg:pt-0">
              <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
              <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
              <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
              <div className="w-7 h-7 rounded-md bg-surface-card animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default AdminServersTabSkeleton;
