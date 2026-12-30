'use client';

import React from 'react';
import { ArrowUpDown } from 'lucide-react';
import { SelectDropdown, type SelectDropdownOption } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';

interface AdminGiftSortProps {
  sortBy: string;
  setSortBy: (val: string) => void;
}

export function AdminGiftSort({ sortBy, setSortBy }: AdminGiftSortProps) {
  const t = useTranslations('Admin.gifts');
  const tCommon = useTranslations('Common');

  const options: SelectDropdownOption[] = [
    { label: t('sortCreatedDesc'), value: 'created_desc' },
    { label: t('sortCreatedAsc'), value: 'created_asc' },
    { label: t('sortCoinsDesc'), value: 'coins_desc' },
    { label: t('sortCoinsAsc'), value: 'coins_asc' },
    { label: t('sortUsesDesc'), value: 'uses_desc' },
    { label: t('sortUsesAsc'), value: 'uses_asc' },
    { label: t('sortStatusActive'), value: 'status_active' },
    { label: t('sortStatusExpired'), value: 'status_expired' },
  ];

  return (
    <div className="w-full sm:w-[180px] min-w-0">
      <SelectDropdown
        value={sortBy}
        onChange={setSortBy}
        options={options}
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
  );
}
