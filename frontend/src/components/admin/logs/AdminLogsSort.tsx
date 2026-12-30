'use client';

import React from 'react';
import { ArrowDownUp } from 'lucide-react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';

interface AdminLogsSortProps {
  sortBy: string;
  setSortBy: (sort: string) => void;
  loading: boolean;
}

export function AdminLogsSort({ sortBy, setSortBy, loading }: AdminLogsSortProps) {
  const t = useTranslations('AdminLogs');

  const options = [
    { label: t('sortNewest'), value: 'date_desc' },
    { label: t('sortOldest'), value: 'date_asc' },
    { label: t('sortActionAsc'), value: 'action_asc' },
    { label: t('sortActionDesc'), value: 'action_desc' },
    { label: t('sortTypeAsc'), value: 'type_asc' },
  ];

  return (
    <div className="w-full min-w-0 sm:w-[180px]">
      <SelectDropdown
        value={sortBy}
        onChange={setSortBy}
        disabled={loading}
        className="w-full"
        buttonClassName="h-[42px] text-xs bg-surface-1 border border-line-subtle text-fg-dim hover:text-fg-secondary hover:bg-surface-3 hover:border-line-focus focus:border-line-focus transition-colors"
        menuClassName="bg-surface-1 border border-line-subtle"
        placeholder={t('sort')}
        renderSelected={(opt) => (
          <div className="flex items-center gap-[7px] truncate">
            <ArrowDownUp size={14} className="text-fg-dim shrink-0" />
            <span className="truncate">{opt?.label ?? t('sort')}</span>
          </div>
        )}
        options={options}
      />
    </div>
  );
}

export default AdminLogsSort;
