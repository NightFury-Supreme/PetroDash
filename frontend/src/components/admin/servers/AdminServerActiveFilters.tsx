'use client';

import React from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { LocationOption, EggOption } from '@/hooks/admin/servers';

interface AdminServerActiveFiltersProps {
  activeFilterCount: number;
  locationFilter: string;
  eggFilter: string;
  locations: LocationOption[];
  eggs: EggOption[];
  removeFilter: (type: 'location' | 'egg') => void;
  clearFilters: () => void;
}

export function AdminServerActiveFilters({
  activeFilterCount,
  locationFilter,
  eggFilter,
  locations,
  eggs,
  removeFilter,
  clearFilters,
}: AdminServerActiveFiltersProps) {
  const t = useTranslations('admin.servers');

  if (activeFilterCount === 0) return null;

  return (
    <div className="min-h-[38px] flex items-center gap-[6px] flex-wrap pt-2.5">
      <span className="mr-[3px] text-fg-ghost text-[8px]">{t('activeFilters')}</span>

      {locationFilter !== 'all' && (
        <div className="h-[25px] inline-flex items-center gap-[6px] pl-[9px] pr-[7px] border border-line-subtle rounded-[5px] bg-surface-2 text-fg-dim text-[8px]">
          {t('node')}: {locations.find((l) => l.id === locationFilter)?.name || locationFilter}
          <button
            type="button"
            onClick={() => removeFilter('location')}
            className="w-[16px] h-[16px] flex items-center justify-center rounded-[4px] text-fg-faint hover:bg-surface-hover hover:text-fg-body transition-colors"
          >
            <X size={11} />
          </button>
        </div>
      )}

      {eggFilter !== 'all' && (
        <div className="h-[25px] inline-flex items-center gap-[6px] pl-[9px] pr-[7px] border border-line-subtle rounded-[5px] bg-surface-2 text-fg-dim text-[8px]">
          {t('egg')}: {eggs.find((e) => e.id === eggFilter)?.name || eggFilter}
          <button
            type="button"
            onClick={() => removeFilter('egg')}
            className="w-[16px] h-[16px] flex items-center justify-center rounded-[4px] text-fg-faint hover:bg-surface-hover hover:text-fg-body transition-colors"
          >
            <X size={11} />
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={clearFilters}
        className="text-[10px] text-[#ff5722] hover:text-[#ff6939] hover:underline ml-2"
      >
        {t('clearAll')}
      </button>
    </div>
  );
}
