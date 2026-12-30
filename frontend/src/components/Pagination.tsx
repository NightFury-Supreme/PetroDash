import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  loading?: boolean;
  itemName?: string;
}

export function Pagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  loading = false,
  itemName = 'items',
}: PaginationProps) {
  const t = useTranslations('Common');

  if (totalPages <= 1) return null;

  const translatedItemName = t.has(itemName) ? t(itemName) : itemName;
  const startItem = totalItems > 0 ? (currentPage - 1) * pageSize + 1 : 0;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 4; i++) pages.push(i);
        pages.push('...');
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1);
        pages.push('...');
        for (let i = totalPages - 3; i <= totalPages; i++) pages.push(i);
      } else {
        pages.push(1);
        pages.push('...');
        pages.push(currentPage - 1);
        pages.push(currentPage);
        pages.push(currentPage + 1);
        pages.push('...');
        pages.push(totalPages);
      }
    }
    return pages;
  };

  return (
    <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 border-t border-foreground/[0.06] pt-4 sm:pt-5">
      <p className="text-[11px] text-fg-dim tabular-nums">
        {t('showing')} {startItem}-{endItem} {t('of')} {totalItems} {translatedItemName}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          disabled={currentPage === 1 || loading}
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-foreground/[0.07] text-fg-dim transition-all duration-150 active:scale-95 hover:bg-foreground/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
          aria-label={t('previousPage')}
        >
          <ChevronLeft size={14} className="rtl:rotate-180" />
        </button>

        {getPageNumbers().map((pageNumber, index) => {
          if (pageNumber === '...') {
            return (
              <div key={`ellipsis-${index}`} className="flex h-8 w-8 items-center justify-center text-fg-faint text-xs">
                ...
              </div>
            );
          }

          return (
            <button
              key={pageNumber}
              type="button"
              onClick={() => onPageChange(pageNumber as number)}
              disabled={loading}
              className={`flex h-8 min-w-8 items-center justify-center rounded-md px-2.5 text-xs tabular-nums transition-all duration-150 active:scale-95 ${
                currentPage === pageNumber
                  ? 'bg-[#FF5722] text-white font-medium'
                  : 'text-fg-dim hover:bg-foreground/[0.04] hover:text-foreground disabled:opacity-50'
              }`}
            >
              {pageNumber}
            </button>
          );
        })}

        <button
          type="button"
          disabled={currentPage === totalPages || loading}
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-foreground/[0.07] text-fg-dim transition-all duration-150 active:scale-95 hover:bg-foreground/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
          aria-label={t('nextPage')}
        >
          <ChevronRight size={14} className="rtl:rotate-180" />
        </button>
      </div>
    </div>
  );
}
