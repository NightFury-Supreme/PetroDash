'use client';

import React from 'react';
import { ArrowUpDown } from 'lucide-react';
import { SelectDropdown, type SelectDropdownOption } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';

interface AdminServerSortProps {
  sortBy: string;
  setSortBy: (val: string) => void;
}

export function AdminServerSort({ sortBy, setSortBy }: AdminServerSortProps) {
  const t = useTranslations('admin.servers');

  const options: SelectDropdownOption[] = [
    { label: t('sortCreatedNewest'), value: 'created_desc' },
    { label: t('sortCreatedOldest'), value: 'created_asc' },
    { label: t('sortNameAsc'), value: 'name_asc' },
    { label: t('sortNameDesc'), value: 'name_desc' },
    { label: t('sortCpuDesc'), value: 'cpu_desc' },
    { label: t('sortMemoryDesc'), value: 'memory_desc' },
    { label: t('sortDiskDesc'), value: 'disk_desc' },
  ];

  return (
    <div className="flex-1 min-w-0 sm:flex-none sm:w-[180px]">
      <SelectDropdown
        value={sortBy}
        onChange={setSortBy}
        options={options}
        className="w-full"
        buttonClassName="h-[42px] text-xs bg-surface-1 border border-line-subtle text-fg-dim hover:text-fg-secondary hover:bg-surface-3 hover:border-line-focus focus:border-line-focus transition-colors"
        menuClassName="bg-surface-1 border border-line-subtle"
        placeholder={t('sort')}
        renderSelected={(opt) => (
          <div className="flex items-center gap-1.5 truncate">
            <ArrowUpDown size={14} className="text-fg-dim shrink-0" />
            <span className="truncate">{opt?.label ?? t('sort')}</span>
          </div>
        )}
      />
    </div>
  );
}
