'use client';

import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { SelectDropdown, type SelectDropdownOption } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';

interface AdminGiftFiltersProps {
  statusFilter: string;
  setStatusFilter: (val: string) => void;
  activeFilterCount?: number;
  clearFilters?: () => void;
}

export function AdminGiftFilters({
  statusFilter,
  setStatusFilter,
}: AdminGiftFiltersProps) {
  const t = useTranslations('Admin.gifts');

  const options: SelectDropdownOption[] = [
    { label: t('allStatus'), value: 'all' },
    { label: t('statusActive'), value: 'active' },
    { label: t('statusInactive'), value: 'inactive' },
  ];

  return (
    <div className="w-full sm:w-[150px] min-w-0">
      <SelectDropdown
        value={statusFilter}
        onChange={setStatusFilter}
        options={options}
        className="w-full"
        buttonClassName="h-[42px] text-xs bg-surface-1 border border-line-subtle text-fg-dim hover:text-fg-secondary hover:bg-surface-3 hover:border-line-focus focus:border-line-focus transition-colors"
        menuClassName="bg-surface-1 border border-line-subtle"
        placeholder={t('allStatus')}
        renderSelected={(opt) => (
          <div className="flex items-center gap-1.5 truncate">
            <SlidersHorizontal size={14} className="text-fg-dim shrink-0" />
            <span className="truncate">{opt?.label ?? t('allStatus')}</span>
          </div>
        )}
      />
    </div>
  );
}

export default AdminGiftFilters;
