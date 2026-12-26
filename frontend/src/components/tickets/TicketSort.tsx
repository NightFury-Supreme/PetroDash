'use client';

import React from 'react';
import { SelectDropdown, SelectDropdownOption } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';

interface TicketSortProps {
  value: string;
  onChange: (val: string) => void;
}

export function TicketSort({ value, onChange }: TicketSortProps) {
  const t = useTranslations('Tickets');

  const options: SelectDropdownOption[] = [
    { label: t('sortUpdatedNewest'), value: 'updated_desc' },
    { label: t('sortUpdatedOldest'), value: 'updated_asc' },
    { label: t('sortCreatedNewest'), value: 'created_desc' },
    { label: t('sortCreatedOldest'), value: 'created_asc' },
    { label: t('sortPriorityHigh'), value: 'priority_desc' },
    { label: t('sortPriorityLow'), value: 'priority_asc' }
  ];

  return (
    <div className="flex-1 min-w-0 sm:flex-none sm:w-[180px]">
      <SelectDropdown
        value={value}
        onChange={onChange}
        options={options}
        className="w-full"
        buttonClassName="h-[42px] text-xs bg-surface-1 border border-line-subtle text-fg-dim hover:text-fg-secondary hover:bg-surface-3 hover:border-line-focus focus:border-line-focus transition-colors"
        menuClassName="bg-surface-1 border border-line-subtle"
        placeholder={t('sortTitle')}
      />
    </div>
  );
}
