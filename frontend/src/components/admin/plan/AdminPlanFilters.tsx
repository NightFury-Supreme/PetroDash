'use client';

import React, { useState, useEffect, useRef } from 'react';
import { SlidersHorizontal, ChevronDown } from 'lucide-react';
import { SelectDropdown, type SelectDropdownOption } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';

interface AdminPlanFiltersProps {
  categoryFilter: string;
  setCategoryFilter: (val: string) => void;
  statusFilter: string;
  setStatusFilter: (val: string) => void;
  categories: string[];
  activeFilterCount: number;
  clearFilters: () => void;
}

export function AdminPlanFilters({
  categoryFilter,
  setCategoryFilter,
  statusFilter,
  setStatusFilter,
  categories,
  activeFilterCount,
  clearFilters,
}: AdminPlanFiltersProps) {
  const t = useTranslations('Admin.plan');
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

  const categoryOptions: SelectDropdownOption[] = [
    { label: t('allCategories'), value: 'all' },
    ...categories.map((c) => ({ label: c, value: c })),
  ];

  const statusOptions: SelectDropdownOption[] = [
    { label: t('allVisibilities'), value: 'all' },
    { label: t('public'), value: 'public' },
    { label: t('unlisted'), value: 'unlisted' },
    { label: tCommon('disabled'), value: 'disabled' },
  ];

  return (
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
          <span className="text-xs text-fg-dim group-hover:text-fg-secondary transition-colors truncate">{t('filters')}</span>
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
            <strong className="text-fg-body text-xs font-semibold mb-[2px]">{t('filters')}</strong>
            <span className="text-fg-subtle text-[10px]">{t('narrowDownPlans')}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[15px] p-3">
            <div className="flex flex-col gap-[7px]">
              <label className="text-fg-subtle text-[9px] font-semibold uppercase tracking-[0.7px]">{t('category')}</label>
              <SelectDropdown
                value={categoryFilter}
                options={categoryOptions}
                onChange={setCategoryFilter}
                className="w-full"
                buttonClassName="h-8 text-xs bg-surface-4 border border-line-subtle text-fg-secondary hover:bg-surface-5 hover:border-line-strong"
                menuClassName="bg-surface-4 border border-line-subtle"
              />
            </div>

            <div className="flex flex-col gap-[7px]">
              <label className="text-fg-subtle text-[9px] font-semibold uppercase tracking-[0.7px]">{t('visibility')}</label>
              <SelectDropdown
                value={statusFilter}
                options={statusOptions}
                onChange={setStatusFilter}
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
              onClick={() => setOpen(false)}
              className="h-8 px-3.5 rounded-md text-xs font-medium bg-foreground/10 text-foreground hover:bg-foreground/15 transition-colors border border-foreground/10"
            >
              {tCommon('applyFilters')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminPlanFilters;
