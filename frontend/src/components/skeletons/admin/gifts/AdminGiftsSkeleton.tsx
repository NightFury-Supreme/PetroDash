'use client';

import React from 'react';
import { Search, SlidersHorizontal, ChevronDown, ArrowUpDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

export interface AdminGiftsSkeletonProps {
  rows?: number;
}

const GIFT_TABLE_COLS = 'lg:grid-cols-[1.2fr_1fr_1.8fr_80px_100px_80px_100px]';

export function AdminGiftsRowsSkeleton({ rows = 5 }: AdminGiftsSkeletonProps) {
  return (
    <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={`flex flex-col gap-3 px-4 py-4 sm:px-5 lg:grid ${GIFT_TABLE_COLS} lg:gap-4 lg:py-5 lg:items-center`}
        >
          <div className="flex items-start justify-between gap-3 lg:block lg:min-w-0">
            <div className="min-w-0 flex-1">
              <div className="w-28 max-w-full h-4 bg-surface-strong rounded animate-pulse" />
              <div className="w-20 max-w-full h-2.5 bg-surface-card rounded animate-pulse mt-1" />
            </div>
            <div className="flex gap-1.5 shrink-0 lg:hidden">
              <div className="w-7 h-7 rounded-md bg-surface border border-foreground/[0.04] animate-pulse" />
              <div className="w-7 h-7 rounded-md bg-surface border border-foreground/[0.04] animate-pulse" />
              <div className="w-7 h-7 rounded-md bg-surface border border-foreground/[0.04] animate-pulse" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:contents">
            <div className="min-w-0">
              <div className="w-12 h-2 bg-surface-card rounded animate-pulse lg:hidden mb-1" />
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-surface-strong animate-pulse shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="w-20 h-3.5 bg-surface-strong rounded animate-pulse" />
                  <div className="w-28 max-w-full h-2.5 bg-surface-card rounded animate-pulse mt-1" />
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <div className="w-12 h-2 bg-surface-card rounded animate-pulse lg:hidden mb-1" />
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="w-14 h-3 bg-surface-strong rounded animate-pulse" />
                <div className="w-1.5 h-2.5 bg-surface-card rounded animate-pulse" />
                <div className="w-16 h-3 bg-surface-strong rounded animate-pulse" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-x-3 gap-y-2 lg:contents">
            <div className="min-w-0">
              <div className="w-10 h-2 bg-surface-card rounded animate-pulse lg:hidden mb-1" />
              <div className="w-12 h-3.5 bg-surface-strong rounded animate-pulse" />
            </div>

            <div className="min-w-0">
              <div className="w-12 h-2 bg-surface-card rounded animate-pulse lg:hidden mb-1" />
              <div className="w-16 h-3.5 bg-surface-strong rounded animate-pulse" />
            </div>

            <div className="min-w-0">
              <div className="w-10 h-2 bg-surface-card rounded animate-pulse lg:hidden mb-1" />
              <div className="w-14 h-3.5 bg-surface-strong rounded animate-pulse" />
            </div>
          </div>

          <div className="hidden lg:block min-w-0">
            <div className="flex justify-end gap-2">
              <div className="w-7 h-7 rounded-md bg-surface border border-foreground/[0.04] animate-pulse" />
              <div className="w-7 h-7 rounded-md bg-surface border border-foreground/[0.04] animate-pulse" />
              <div className="w-7 h-7 rounded-md bg-surface border border-foreground/[0.04] animate-pulse" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminGiftsSkeleton({ rows = 5 }: AdminGiftsSkeletonProps) {
  const t = useTranslations('Admin.gifts');
  const tCommon = useTranslations('Common');
  const cols = GIFT_TABLE_COLS;

  return (
    <div className="flex flex-col space-y-5 sm:space-y-6 animate-in fade-in duration-300" aria-busy="true" aria-live="polite">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#FF5722] tracking-tight">{t('title')}</h1>
          <p className="text-fg-dim mt-1 text-sm">{t('description')}</p>
        </div>
        <div className="self-start sm:self-auto h-8 w-28 shrink-0 rounded-md bg-surface border border-foreground/[0.06] animate-pulse" />
      </div>

      <section>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-[10px] mb-5 sm:mb-6">
          <div className="relative w-full shrink-0 sm:flex-1 sm:shrink h-[42px] flex items-center gap-2 sm:gap-[10px] px-[11px] sm:px-[13px] border border-line-subtle rounded-[7px] bg-surface-1">
            <Search size={15} className="text-fg-faint shrink-0" />
            <div className="w-32 h-3 bg-surface-card rounded animate-pulse" />
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-[7px] w-full sm:w-auto">
            <div className="w-full sm:w-[150px] h-[42px] rounded-lg border border-line-subtle bg-surface-1 px-3 flex items-center justify-between min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <SlidersHorizontal size={14} className="text-fg-dim shrink-0" />
                <span className="truncate text-xs text-fg-dim">{tCommon('filters')}</span>
              </div>
              <ChevronDown size={14} className="text-fg-dim shrink-0" />
            </div>

            <div className="w-full sm:w-[180px] h-[42px] rounded-lg border border-line-subtle bg-surface-1 px-3 flex items-center justify-between min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <ArrowUpDown size={14} className="text-fg-dim shrink-0" />
                <span className="truncate text-xs text-fg-dim">{tCommon('sort')}</span>
              </div>
              <ChevronDown size={14} className="text-fg-dim shrink-0" />
            </div>
          </div>
        </div>

        <div className="w-full">
          <div className={`hidden gap-4 lg:grid ${cols} border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-fg-faint`}>
            <span>{t('code')}</span>
            <span>{t('creator')}</span>
            <span>{t('rewards')}</span>
            <span>{t('uses')}</span>
            <span>{t('expires')}</span>
            <span>{tCommon('status')}</span>
            <span className="text-end">{t('actions')}</span>
          </div>

          <AdminGiftsRowsSkeleton rows={rows} />
        </div>
      </section>
    </div>
  );
}

export default AdminGiftsSkeleton;
