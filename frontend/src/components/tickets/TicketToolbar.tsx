'use client';

import React from 'react';
import { Search, X } from 'lucide-react';
import { TicketCategoryFilter } from './TicketCategoryFilter';
import { TicketSort } from './TicketSort';

interface TicketToolbarProps {
  query: string;
  placeholder: string;
  categories: string[];
  categoryValue: string;
  sortValue: string;
  className?: string;
  onQueryChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onSortChange: (value: string) => void;
}

export function TicketToolbar({
  query,
  placeholder,
  categories,
  categoryValue,
  sortValue,
  className = 'mb-5',
  onQueryChange,
  onCategoryChange,
  onSortChange,
}: TicketToolbarProps) {
  return (
    <div className={`flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-[10px] ${className}`}>
      <div className="relative w-full shrink-0 sm:flex-1 sm:shrink h-[42px] flex items-center gap-2 sm:gap-[10px] px-[11px] sm:px-[13px] border border-line-subtle rounded-[7px] bg-surface-1 text-fg-faint focus-within:border-line-focus focus-within:bg-surface-3 transition-colors">
        <Search size={14} className="shrink-0 text-fg-faint" />
        <input
          type="text"
          placeholder={placeholder}
          className="w-full min-w-0 border-0 outline-none bg-transparent text-fg-secondary text-xs sm:text-[11px] placeholder:text-fg-faint"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            className="shrink-0 w-[23px] h-[23px] flex items-center justify-center rounded-[5px] text-fg-subtle hover:bg-surface-card hover:text-fg-body transition-colors"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:shrink-0 w-full sm:w-auto">
        <TicketCategoryFilter
          categories={categories}
          value={categoryValue}
          onChange={onCategoryChange}
        />
        <TicketSort value={sortValue} onChange={onSortChange} />
      </div>
    </div>
  );
}
