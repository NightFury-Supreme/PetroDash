'use client';

import React from 'react';
import { Search, X, ArrowUpDown } from 'lucide-react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { AdminPlanFilters } from './AdminPlanFilters';
import { useTranslations } from 'next-intl';

interface AdminPlansSearchBarProps {
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  categoryFilter: string;
  setCategoryFilter: (value: string) => void;
  statusFilter: string;
  setStatusFilter: (value: string) => void;
  sort: string;
  setSort: (value: string) => void;
  categories: string[];
  activeFilterCount: number;
  clearFilters: () => void;
}

export function AdminPlansSearchBar({
  searchQuery,
  setSearchQuery,
  categoryFilter,
  setCategoryFilter,
  statusFilter,
  setStatusFilter,
  sort,
  setSort,
  categories,
  activeFilterCount,
  clearFilters,
}: AdminPlansSearchBarProps) {
  const t = useTranslations('Admin.plan');
  const tCommon = useTranslations('Common');

  const sortOptions = [
    { value: 'newest', label: t('sortNewest') },
    { value: 'oldest', label: t('sortOldest') },
    { value: 'name_asc', label: t('sortNameAsc') },
    { value: 'name_desc', label: t('sortNameDesc') },
    { value: 'price_desc', label: t('sortPriceDesc') },
    { value: 'price_asc', label: t('sortPriceAsc') },
  ];

  return (
    <div className="flex flex-col sm:flex-row items-center gap-[10px] mb-6">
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
        <AdminPlanFilters
          categoryFilter={categoryFilter}
          setCategoryFilter={setCategoryFilter}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          categories={categories}
          activeFilterCount={activeFilterCount}
          clearFilters={clearFilters}
        />
        <div className="flex-1 min-w-0 sm:flex-none sm:w-[180px]">
          <SelectDropdown
            value={sort}
            options={sortOptions}
            onChange={setSort}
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
  );
}

export default AdminPlansSearchBar;

