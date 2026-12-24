"use client";

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Plus, Search, X } from 'lucide-react';
import { AdminGiftsSkeleton } from '@/components/skeletons/admin/gifts';
import { Pagination } from '@/components/Pagination';
import { AdminGiftsTable } from './AdminGiftsTable';
import { AdminGiftFilters } from './AdminGiftFilters';
import { AdminGiftSort } from './AdminGiftSort';
import { useTranslations } from 'next-intl';
import { useAdminGift } from '@/hooks/admin/gift';

const AdminCreateGiftDrawer = dynamic(
  () => import('./drawers/AdminCreateGiftDrawer').then((m) => m.AdminCreateGiftDrawer),
  { ssr: false }
);

const AdminEditGiftDrawer = dynamic(
  () => import('./drawers/AdminEditGiftDrawer').then((m) => m.AdminEditGiftDrawer),
  { ssr: false }
);

const AdminGiftRedemptionsDrawer = dynamic(
  () => import('./drawers/AdminGiftRedemptionsDrawer').then((m) => m.AdminGiftRedemptionsDrawer),
  { ssr: false }
);

const AdminDeleteGiftDrawer = dynamic(
  () => import('./drawers/AdminDeleteGiftDrawer').then((m) => m.AdminDeleteGiftDrawer),
  { ssr: false }
);

export function GiftsPageContent() {
  const t = useTranslations('Admin.gifts');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');

  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);

  const { gifts, pagination, loading, error, fetchGifts, setLoading } = useAdminGift(currentPage, query, tab, sortBy);
  const [hasLoaded, setHasLoaded] = useState(false);

  useEffect(() => {
    if (!loading) setHasLoaded(true);
  }, [loading]);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingGiftId, setEditingGiftId] = useState<string | null>(null);
  const [viewingRedemptionsId, setViewingRedemptionsId] = useState<string | null>(null);
  const [deletingGift, setDeletingGift] = useState<{ id: string; code: string } | null>(null);

  const handleDelete = (id: string) => {
    const gift = gifts.find((g) => g.id === id);
    if (gift) {
      setDeletingGift({ id: gift.id, code: gift.code });
    }
  };

  if (loading && !hasLoaded && gifts.length === 0) return <AdminGiftsSkeleton />;

  return (
    <div className="flex flex-col space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#FF5722] tracking-tight">{t('title')}</h1>
          <p className="text-fg-dim mt-1 text-sm">{t('description')}</p>
        </div>
        <button
          onClick={() => setIsCreateOpen(true)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors bg-[#FF5722] text-white hover:bg-[#ff6939]"
        >
          <Plus size={12} />
          {t('createGift')}
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm flex items-center justify-between">
          <span>{tErrorBackend.has(error) ? tErrorBackend(error) : error}</span>
          <button
            onClick={() => fetchGifts({ force: true })}
            className="underline text-xs hover:text-red-700 dark:hover:text-red-300 ml-4 shrink-0"
          >
            {tCommon('retry')}
          </button>
        </div>
      )}

      <section className="mt-[25px]">
        <div className="flex flex-col sm:flex-row items-center gap-[10px] mb-6">
          <div className="relative flex-1 h-[42px] flex items-center gap-[10px] px-[13px] border border-line-subtle rounded-[7px] bg-surface-1 text-fg-faint focus-within:border-line-focus focus-within:bg-surface-3 transition-colors w-full">
            <Search size={15} />
            <input
              value={query}
              onChange={(e) => {
                setLoading(true);
                setQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={t('searchPlaceholder')}
              className="w-full min-w-0 border-0 outline-none bg-transparent text-fg-secondary text-[11px] placeholder:text-fg-faint"
            />
            {query && (
              <button
                onClick={() => {
                  setLoading(true);
                  setQuery('');
                  setCurrentPage(1);
                }}
                className="w-[23px] h-[23px] flex-shrink-0 flex items-center justify-center rounded-[5px] text-fg-subtle hover:bg-surface-card hover:text-fg-body transition-colors"
                aria-label={tCommon('clearSearch')}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-[7px] w-full sm:w-auto">
            <AdminGiftFilters
              statusFilter={tab}
              setStatusFilter={(val) => {
                setLoading(true);
                setTab(val);
                setCurrentPage(1);
              }}
              activeFilterCount={tab !== 'all' ? 1 : 0}
              clearFilters={() => {
                setLoading(true);
                setTab('all');
                setCurrentPage(1);
              }}
            />
            <AdminGiftSort
              sortBy={sortBy}
              setSortBy={(val) => {
                setLoading(true);
                setSortBy(val);
                setCurrentPage(1);
              }}
            />
          </div>
        </div>

        <div className="relative min-h-[400px]">
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/50 backdrop-blur-sm">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#FF5722] border-t-transparent"></div>
            </div>
          )}

          <AdminGiftsTable
            gifts={gifts}
            onEdit={setEditingGiftId}
            onDelete={handleDelete}
            onRedemptions={setViewingRedemptionsId}
          />
        </div>

        <Pagination
          currentPage={currentPage}
          totalPages={pagination.totalPages}
          totalItems={pagination.total}
          pageSize={10}
          onPageChange={setCurrentPage}
          loading={loading}
          itemName={tCommon('gifts')}
        />
      </section>

      <AdminCreateGiftDrawer
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={fetchGifts}
      />

      <AdminEditGiftDrawer
        isOpen={!!editingGiftId}
        giftId={editingGiftId}
        onClose={() => setEditingGiftId(null)}
        onSuccess={fetchGifts}
      />

      <AdminGiftRedemptionsDrawer
        giftId={viewingRedemptionsId}
        onClose={() => setViewingRedemptionsId(null)}
      />

      <AdminDeleteGiftDrawer
        isOpen={!!deletingGift}
        onClose={() => setDeletingGift(null)}
        onSuccess={() => {
          setDeletingGift(null);
          fetchGifts();
        }}
        giftId={deletingGift?.id || null}
        giftCode={deletingGift?.code || null}
      />
    </div>
  );
}
export default GiftsPageContent;
