import React from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface AdminPlanActiveFiltersProps {
  activeFilterCount: number;
  categoryFilter: string;
  statusFilter: string;
  removeFilter: (type: 'category' | 'status') => void;
  clearFilters: () => void;
}

export function AdminPlanActiveFilters({
  activeFilterCount,
  categoryFilter,
  statusFilter,
  removeFilter,
  clearFilters,
}: AdminPlanActiveFiltersProps) {
  const t = useTranslations('Admin.plan');
  const tCommon = useTranslations('Common');

  if (activeFilterCount === 0) return null;

  const getStatusLabel = (val: string) => {
    if (val === 'public') return t('public');
    if (val === 'unlisted') return t('unlisted');
    if (val === 'disabled') return tCommon('disabled');
    return val;
  };

  return (
    <div className="min-h-[32px] flex items-center gap-1.5 flex-wrap pt-1">
      <span className="me-[3px] text-fg-faint text-[10px]">{t('activeFilters')}</span>

      {categoryFilter !== 'all' && (
        <div className="h-[26px] inline-flex items-center gap-1.5 ps-2.5 pe-1.5 border border-line-subtle rounded-[5px] bg-surface-2 text-fg-dim text-[10px]">
          {t('category')}: {categoryFilter}
          <button
            type="button"
            onClick={() => removeFilter('category')}
            className="w-[16px] h-[16px] flex items-center justify-center rounded-[4px] text-fg-faint hover:bg-surface-hover hover:text-fg-body transition-colors"
          >
            <X size={11} />
          </button>
        </div>
      )}

      {statusFilter !== 'all' && (
        <div className="h-[26px] inline-flex items-center gap-1.5 ps-2.5 pe-1.5 border border-line-subtle rounded-[5px] bg-surface-2 text-fg-dim text-[10px]">
          {t('visibility')}: {getStatusLabel(statusFilter)}
          <button
            type="button"
            onClick={() => removeFilter('status')}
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
  );
}
