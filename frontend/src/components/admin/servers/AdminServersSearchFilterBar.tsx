'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Search, X } from 'lucide-react';
import { AdminServerFilters } from './AdminServerFilters';
import { AdminServerSort } from './AdminServerSort';
import { AdminServerActiveFilters } from './AdminServerActiveFilters';
import type { ActiveTab } from './AdminServersSidebar';
import type { LocationOption, EggOption } from '@/hooks/admin/servers';

interface AdminServersSearchFilterBarProps {
  activeTab: ActiveTab;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  locationFilter: string;
  setLocationFilter: (loc: string) => void;
  eggFilter: string;
  setEggFilter: (egg: string) => void;
  sortBy: string;
  setSortBy: (sort: string) => void;
  locations: LocationOption[];
  eggs: EggOption[];
  onOpenClearQueue: () => void;
  isAdmin?: boolean;
}

export function AdminServersSearchFilterBar({
  activeTab,
  searchQuery,
  setSearchQuery,
  locationFilter,
  setLocationFilter,
  eggFilter,
  setEggFilter,
  sortBy,
  setSortBy,
  locations,
  eggs,
  onOpenClearQueue,
  isAdmin = true,
}: AdminServersSearchFilterBarProps) {
  const t = useTranslations('admin.servers');
  const tCommon = useTranslations('Common');

  const activeFilterCount = [locationFilter !== 'all', eggFilter !== 'all'].filter(Boolean).length;
  const clearFilters = () => {
    setLocationFilter('all');
    setEggFilter('all');
  };
  const removeFilter = (type: 'location' | 'egg') => {
    if (type === 'location') setLocationFilter('all');
    if (type === 'egg') setEggFilter('all');
  };

  return (
    <div className="flex flex-col space-y-3 sm:space-y-4 mb-5 sm:mb-6">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-[10px]">
        <div className="relative w-full shrink-0 sm:flex-1 sm:shrink h-[42px] flex items-center gap-[10px] px-[13px] border border-line-subtle rounded-[7px] bg-surface-1 text-fg-faint focus-within:border-line-focus focus-within:bg-surface-3 transition-colors">
          <Search size={15} />
          <input
            type="text"
            placeholder={
              activeTab === 'queue'
                ? t('search.queuePlaceholder')
                : activeTab === 'suspended'
                ? t('search.suspendedPlaceholder')
                : t('search.serversPlaceholder')
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-w-0 border-0 outline-none bg-transparent text-fg-secondary text-[11px] placeholder:text-fg-faint"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-[23px] h-[23px] flex-shrink-0 flex items-center justify-center rounded-[5px] text-fg-subtle hover:bg-surface-card hover:text-fg-body transition-colors"
              aria-label={tCommon('clearSearch')}
            >
              <X size={13} />
            </button>
          )}
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-[7px] w-full sm:w-auto">
          <AdminServerFilters
            locationFilter={locationFilter}
            setLocationFilter={setLocationFilter}
            eggFilter={eggFilter}
            setEggFilter={setEggFilter}
            locations={locations}
            eggs={eggs}
            activeFilterCount={activeFilterCount}
            clearFilters={clearFilters}
          />
          <AdminServerSort sortBy={sortBy} setSortBy={setSortBy} />
          {isAdmin && activeTab === 'queue' && (
            <button
              type="button"
              onClick={onOpenClearQueue}
              className="h-[42px] w-full sm:w-auto px-4 flex items-center justify-center rounded-[7px] bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors text-xs font-medium whitespace-nowrap"
            >
              {t('clearQueueTitle')}
            </button>
          )}
        </div>
      </div>

      <AdminServerActiveFilters
        activeFilterCount={activeFilterCount}
        locationFilter={locationFilter}
        eggFilter={eggFilter}
        locations={locations}
        eggs={eggs}
        removeFilter={removeFilter}
        clearFilters={clearFilters}
      />
    </div>
  );
}
