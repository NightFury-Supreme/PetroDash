import { useState, useMemo } from 'react';
import { Search, X, Inbox } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { ShopItem } from '@/hooks/admin/shop/useAdminShop';
import { ShopItemsList } from './ShopItemsList';
import { EditShopItemDrawer } from './EditShopItemDrawer';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';

interface AdminShopContentProps {
  items: ShopItem[];
  editingItem: ShopItem | null;
  isDrawerOpen: boolean;
  saving: boolean;
  onStartEditing: (item: ShopItem) => void;
  onCloseDrawer: () => void;
  onSaveItem: (itemId: string, updates: Partial<ShopItem>) => Promise<void>;
}

export function AdminShopContent({
  items,
  editingItem,
  isDrawerOpen,
  saving,
  onStartEditing,
  onCloseDrawer,
  onSaveItem,
}: AdminShopContentProps) {
  const t = useTranslations('AdminShop');
  const tCommon = useTranslations('Common');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sort, setSort] = useState('name');

  const statusOptions = [
    { value: 'all', label: t('allStatuses') },
    { value: 'enabled', label: t('statusEnabled') },
    { value: 'disabled', label: t('statusDisabled') },
  ];

  const sortOptions = [
    { value: 'name', label: t('sortNameAsc') },
    { value: 'price_asc', label: t('sortPriceAsc') },
    { value: 'price_desc', label: t('sortPriceDesc') },
  ];

  const filteredItems = useMemo(() => {
    let result = [...items];

    if (statusFilter !== 'all') {
      result = result.filter((item) => (statusFilter === 'enabled' ? item.enabled : !item.enabled));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (item) => item.name.toLowerCase().includes(q) || item.key.toLowerCase().includes(q)
      );
    }

    result.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name);
      if (sort === 'price_asc') return a.pricePerUnit - b.pricePerUnit;
      if (sort === 'price_desc') return b.pricePerUnit - a.pricePerUnit;
      return 0;
    });

    return result;
  }, [items, searchQuery, statusFilter, sort]);

  return (
    <>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full shrink-0 sm:flex-1 sm:shrink min-w-0">
          <Search className="absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-faint" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="h-10 w-full rounded-lg border border-foreground/[0.07] bg-foreground/[0.02] ps-10 pe-9 text-xs text-foreground placeholder-foreground/35 transition-all focus:border-[#FF5722]/50 focus:bg-[#FF5722]/[0.02] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={tCommon('clearSearch')}
              className="absolute end-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded text-fg-subtle hover:bg-surface-card hover:text-foreground transition-colors"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="flex-1 min-w-0 sm:flex-none sm:w-[140px]">
            <SelectDropdown
              value={statusFilter}
              options={statusOptions}
              onChange={setStatusFilter}
              className="w-full"
              buttonClassName="h-10 text-xs bg-surface-1 border border-foreground/[0.07] text-fg-dim hover:text-fg-secondary hover:bg-surface-3 transition-colors"
            />
          </div>

          <div className="flex-1 min-w-0 sm:flex-none sm:w-[150px]">
            <SelectDropdown
              value={sort}
              options={sortOptions}
              onChange={setSort}
              className="w-full"
              buttonClassName="h-10 text-xs bg-surface-1 border border-foreground/[0.07] text-fg-dim hover:text-fg-secondary hover:bg-surface-3 transition-colors"
            />
          </div>
        </div>
      </div>

      {(searchQuery.trim() || statusFilter !== 'all') && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] text-foreground/30">{tCommon('activeFilters')}:</span>
          {searchQuery.trim() && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-foreground/[0.08] bg-foreground/[0.03] px-2.5 py-0.5 text-[11px] text-foreground/60">
              {tCommon('search')}: {searchQuery.trim()}
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-foreground/30 hover:text-foreground"
                aria-label={tCommon('removeFilter')}
              >
                <X size={10} />
              </button>
            </span>
          )}
          {statusFilter !== 'all' && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-foreground/[0.08] bg-foreground/[0.03] px-2.5 py-0.5 text-[11px] text-foreground/60">
              {tCommon('status')}: {statusOptions.find((o) => o.value === statusFilter)?.label}
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="text-foreground/30 hover:text-foreground"
                aria-label={tCommon('removeFilter')}
              >
                <X size={10} />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
            }}
            className="text-[11px] text-[#FF5722] hover:underline"
          >
            {tCommon('clearAll')}
          </button>
        </div>
      )}

      {filteredItems.length === 0 ? (
        <EmptyState icon={Inbox} title={t('noItems')} />
      ) : (
        <ShopItemsList items={filteredItems} onStartEditing={onStartEditing} />
      )}

      <EditShopItemDrawer
        item={editingItem}
        isOpen={isDrawerOpen}
        onClose={onCloseDrawer}
        onSave={onSaveItem}
        saving={saving}
      />
    </>
  );
}

export default AdminShopContent;
