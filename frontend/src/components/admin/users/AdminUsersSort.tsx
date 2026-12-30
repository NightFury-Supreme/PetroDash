'use client';

import React from 'react';
import { SelectDropdown, SelectDropdownOption } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';

interface AdminUsersSortProps {
  sortBy: string;
  setSortBy: (val: string) => void;
}

export function AdminUsersSort({ sortBy, setSortBy }: AdminUsersSortProps) {
  const t = useTranslations('admin.users');

  const options: SelectDropdownOption[] = [
    { label: t('sortNewest'), value: 'newest' },
    { label: t('sortOldest'), value: 'oldest' },
    { label: t('sortUsernameAsc'), value: 'username_asc' },
    { label: t('sortUsernameDesc'), value: 'username_desc' },
    { label: t('sortCoinsDesc'), value: 'coins_desc' },
    { label: t('sortCoinsAsc'), value: 'coins_asc' },
  ];

  return (
    <div className="w-[132px] sm:w-[180px]">
      <SelectDropdown
        value={sortBy}
        onChange={setSortBy}
        options={options}
        className="w-full"
        buttonClassName="h-[42px] text-xs bg-surface-1 border border-line-subtle text-fg-dim hover:text-fg-secondary hover:bg-surface-3 hover:border-line-focus focus:border-line-focus transition-colors"
        menuClassName="bg-surface-1 border border-line-subtle"
        placeholder={t('sortBy')}
      />
    </div>
  );
}
