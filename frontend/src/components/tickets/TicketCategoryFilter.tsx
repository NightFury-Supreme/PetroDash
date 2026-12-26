'use client';

import React from 'react';
import { SelectDropdown, SelectDropdownOption } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';

interface TicketCategoryFilterProps {
  categories: string[];
  value: string;
  onChange: (val: string) => void;
}

export function TicketCategoryFilter({ categories, value, onChange }: TicketCategoryFilterProps) {
  const t = useTranslations('Tickets');
  
  const uniqueCats = Array.from(new Set(categories));
  const options: SelectDropdownOption[] = [
    { label: t('allCategories'), value: '' },
    ...uniqueCats.map(c => ({
      label: c ? c.charAt(0).toUpperCase() + c.slice(1) : '', 
      value: c 
    }))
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
      />
    </div>
  );
}
