'use client';

import React from 'react';
import { SelectDropdown, type SelectDropdownOption } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';

interface AdminEggFiltersProps {
  categoryFilter: string;
  setCategoryFilter: (val: string) => void;
  categories: string[];
  activeFilterCount?: number;
  clearFilters?: () => void;
}

export function AdminEggFilters({
  categoryFilter,
  setCategoryFilter,
  categories,
}: AdminEggFiltersProps) {
  const t = useTranslations('admin.eggs');

  const options: SelectDropdownOption[] = [
    { label: t('allCategories'), value: 'all' },
    ...categories.map((c) => ({ label: c, value: c })),
  ];

  return (
    <div className="w-[126px] sm:w-[180px] shrink-0">
      <SelectDropdown
        value={categoryFilter}
        options={options}
        onChange={setCategoryFilter}
        className="w-full"
        buttonClassName="h-[42px] text-xs bg-surface-1 border border-line-subtle text-fg-dim hover:text-fg-secondary hover:bg-surface-3 hover:border-line-focus focus:border-line-focus transition-colors"
        menuClassName="bg-surface-1 border border-line-subtle"
        placeholder={t('allCategories')}
      />
    </div>
  );
}

export default AdminEggFilters;
