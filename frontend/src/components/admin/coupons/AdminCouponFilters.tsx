'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Search, SlidersHorizontal, ArrowUpDown, ChevronDown, X } from 'lucide-react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';

interface AdminCouponFiltersProps {
  status: string;
  type: string;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  sort: string;
  onStatusChange: (value: string) => void;
  onTypeChange: (value: string) => void;
  onSortChange: (value: string) => void;
  onFilter: () => void;
  loading?: boolean;
}

export function AdminCouponFilters({
  status,
  type,
  searchQuery,
  setSearchQuery,
  sort,
  onStatusChange,
  onTypeChange,
  onSortChange,
  onFilter,
  loading: _loading,
}: AdminCouponFiltersProps) {
  const t = useTranslations('Admin.coupons');
  const tCommon = useTranslations('Common');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const statusOptions = [
    { value: 'all', label: t('allStatuses') },
    { value: 'active', label: t('statusEnabled') },
    { value: 'disabled', label: t('statusDisabled') },
    { value: 'expired', label: t('statusExpired') },
  ];

  const typeOptions = [
    { value: 'all', label: t('allTypes') },
    { value: 'percentage', label: t('percentage') },
    { value: 'fixed', label: t('fixed') },
  ];

  const sortOptions = [
    { value: 'newest', label: t('sortNewest') },
    { value: 'oldest', label: t('sortOldest') },
    { value: 'value_desc', label: t('sortValueDesc') },
    { value: 'value_asc', label: t('sortValueAsc') },
    { value: 'redemptions_desc', label: t('sortRedemptionsDesc') },
  ];

  const activeFilterCount = (status !== 'all' ? 1 : 0) + (type !== 'all' ? 1 : 0);

  const clearFilters = () => {
    onStatusChange('all');
    onTypeChange('all');
    setTimeout(onFilter, 0);
  };

  return (
    <div className="flex flex-col space-y-4 mb-6">
      <div className="flex flex-col sm:flex-row items-center gap-[10px]">
        <div className="relative w-full shrink-0 sm:flex-1 sm:shrink h-[42px] flex items-center gap-[10px] px-[13px] border border-line-subtle rounded-[7px] bg-surface-1 text-fg-faint focus-within:border-line-focus focus-within:bg-surface-3 transition-colors">
          <Search size={15} />
          <input
            type="text"
            placeholder={t('searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-w-0 border-0 outline-none bg-transparent text-fg-secondary text-[11px] placeholder:text-fg-faint"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-[23px] h-[23px] flex-shrink-0 flex items-center justify-center rounded-[5px] text-fg-subtle hover:bg-surface-card hover:text-fg-body transition-colors"
              aria-label={tCommon('clearSearch')}
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-[7px] w-full sm:w-auto">
          <div className="relative flex-1 min-w-0 sm:flex-none sm:w-[115px]" ref={ref}>
            <button
              type="button"
              onClick={() => setOpen(!open)}
              className={`group flex h-[42px] w-full items-center justify-between gap-1.5 rounded-lg border px-3 text-xs text-fg-dim transition-colors hover:border-line-focus hover:bg-surface-3 hover:text-fg-secondary focus:outline-none ${
                open ? 'border-line-focus bg-surface-3 text-fg-secondary' : 'border-line-subtle bg-surface-1'
              }`}
            >
              <div className="flex items-center gap-[7px] truncate">
                <SlidersHorizontal size={14} className="text-fg-dim shrink-0 group-hover:text-fg-secondary transition-colors" />
                <span className="text-xs text-fg-dim group-hover:text-fg-secondary transition-colors truncate">{tCommon('filters')}</span>
                {activeFilterCount > 0 && (
                  <span className="min-w-[17px] h-[17px] inline-flex items-center justify-center px-1 rounded-full bg-foreground/10 text-foreground text-[9px] font-bold shrink-0">
                    {activeFilterCount}
                  </span>
                )}
              </div>
              <ChevronDown
                size={14}
                className={`text-fg-dim shrink-0 transition-transform group-hover:text-foreground ${open ? 'rotate-180 text-foreground' : ''}`}
              />
            </button>

            {open && (
              <div className="absolute start-0 sm:start-auto sm:end-0 top-[calc(100%+4px)] z-50 w-[min(320px,calc(100vw-2rem))] rounded-lg border border-line-subtle bg-surface-1 p-1 shadow-xl">
                <div className="min-h-[50px] flex flex-col justify-center px-3 pt-1 border-b border-line pb-3">
                  <strong className="text-fg-body text-xs font-semibold mb-[2px]">{tCommon('filters')}</strong>
                  <span className="text-fg-subtle text-[10px]">{t('narrowDownCoupons')}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-[15px] p-3">
                  <div className="flex flex-col gap-[7px]">
                    <label className="text-fg-subtle text-[9px] font-semibold uppercase tracking-[0.7px]">{t('status')}</label>
                    <SelectDropdown
                      value={status}
                      options={statusOptions}
                      onChange={onStatusChange}
                      className="w-full"
                      buttonClassName="h-8 text-xs bg-surface-4 border border-line-subtle text-fg-secondary hover:bg-surface-5 hover:border-line-strong"
                      menuClassName="bg-surface-4 border border-line-subtle"
                    />
                  </div>

                  <div className="flex flex-col gap-[7px]">
                    <label className="text-fg-subtle text-[9px] font-semibold uppercase tracking-[0.7px]">{t('type')}</label>
                    <SelectDropdown
                      value={type}
                      options={typeOptions}
                      onChange={onTypeChange}
                      className="w-full"
                      buttonClassName="h-8 text-xs bg-surface-4 border border-line-subtle text-fg-secondary hover:bg-surface-5 hover:border-line-strong"
                      menuClassName="bg-surface-4 border border-line-subtle"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 px-3 py-2.5 border-t border-line">
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-xs font-medium text-fg-subtle hover:text-fg-body transition-colors"
                  >
                    {tCommon('clearFilters')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onFilter();
                    }}
                    className="h-8 px-3.5 rounded-md text-xs font-medium bg-foreground/10 text-foreground hover:bg-foreground/15 transition-colors border border-foreground/10"
                  >
                    {tCommon('applyFilters')}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 sm:flex-none sm:w-[180px]">
            <SelectDropdown
              value={sort}
              options={sortOptions}
              onChange={(v) => {
                onSortChange(v);
                setTimeout(onFilter, 0);
              }}
              className="w-full"
              buttonClassName="h-[42px] text-xs bg-surface-1 border border-line-subtle text-fg-dim hover:text-fg-secondary hover:bg-surface-3 hover:border-line-focus focus:border-line-focus transition-colors"
              menuClassName="bg-surface-1 border border-line-subtle"
              placeholder={tCommon('sort')}
              renderSelected={(opt) => (
                <div className="flex items-center gap-1.5 truncate">
                  <ArrowUpDown size={14} className="text-fg-dim shrink-0" />
                  <span className="truncate">{opt?.label ?? tCommon('sort')}</span>
                </div>
              )}
            />
          </div>
        </div>
      </div>

      {activeFilterCount > 0 && (
        <div className="min-h-[32px] flex items-center gap-1.5 flex-wrap pt-1">
          <span className="me-[3px] text-fg-faint text-[10px]">{tCommon('activeFilters')}</span>

          {status !== 'all' && (
            <div className="h-[26px] inline-flex items-center gap-1.5 ps-2.5 pe-1.5 border border-line-subtle rounded-[5px] bg-surface-2 text-fg-dim text-[10px]">
              {t('status')}: {statusOptions.find((o) => o.value === status)?.label || status}
              <button
                type="button"
                onClick={() => {
                  onStatusChange('all');
                  setTimeout(onFilter, 0);
                }}
                className="w-[16px] h-[16px] flex items-center justify-center rounded-[4px] text-fg-faint hover:bg-surface-hover hover:text-fg-body transition-colors"
              >
                <X size={11} />
              </button>
            </div>
          )}

          {type !== 'all' && (
            <div className="h-[26px] inline-flex items-center gap-1.5 ps-2.5 pe-1.5 border border-line-subtle rounded-[5px] bg-surface-2 text-fg-dim text-[10px]">
              {t('type')}: {typeOptions.find((o) => o.value === type)?.label || type}
              <button
                type="button"
                onClick={() => {
                  onTypeChange('all');
                  setTimeout(onFilter, 0);
                }}
                className="w-[16px] h-[16px] flex items-center justify-center rounded-[4px] text-fg-faint hover:bg-surface-hover hover:text-fg-body transition-colors"
              >
                <X size={11} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={clearFilters}
            className="text-[11px] text-[#ff5722] hover:text-[#ff6939] hover:underline ms-1.5"
          >
            {tCommon('clearAll')}
          </button>
        </div>
      )}
    </div>
  );
}

export default AdminCouponFilters;

