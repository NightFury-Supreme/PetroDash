import React, { useMemo, useState } from 'react';
import { Plus, Save, Settings, X, Loader2 } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { useTranslations } from 'next-intl';
import { useAdminTicketCategories } from '@/hooks/admin/tickets/useAdminTicketCategories';
import { TicketCategoriesList } from './TicketCategoriesList';

interface TicketSettingsProps {
  isOpen?: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export function TicketSettings({ isOpen = true, onClose, onSaved }: TicketSettingsProps) {
  const { categories, loading, saving, addCategory, removeCategory, save } = useAdminTicketCategories({ enabled: isOpen });
  const [newCategory, setNewCategory] = useState('');

  const t = useTranslations('AdminTickets');
  const tCommon = useTranslations('Common');

  const normalizedNewCategory = newCategory.trim();
  const canAdd = normalizedNewCategory.length > 0 && normalizedNewCategory.length <= 32;

  const categoryExists = useMemo(() => {
    return categories.some(
      (category) => category.name.toLowerCase() === normalizedNewCategory.toLowerCase()
    );
  }, [categories, normalizedNewCategory]);

  const handleAdd = () => {
    if (!canAdd || categoryExists) return;
    const added = addCategory(normalizedNewCategory);
    if (added) setNewCategory('');
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('ticketSettings')}
      subtitle={t('manageTicketCategories')}
      icon={<Settings className="text-fg-secondary" size={22} />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            onClick={async () => {
              const saved = await save();
              if (saved) {
                onSaved?.();
                onClose();
              }
            }}
            disabled={saving || loading}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
              saving || loading
                ? 'bg-surface-4 text-fg-dim cursor-not-allowed'
                : 'bg-[#FF5722] text-white hover:bg-[#FF6B32]'
            }`}
          >
            {saving ? <Loader2 size={14} className="animate-spin shrink-0" /> : <Save size={14} className="shrink-0" />}
            <span>{saving ? t('saving') : tCommon('saveChanges')}</span>
          </button>
        </div>
      }
    >
      {loading ? (
        <div className="flex flex-col min-h-0 space-y-8 pointer-events-none">
          <section>
            <div className="h-5 w-32 rounded bg-foreground/[0.05] animate-pulse" />
            <div className="mt-2 h-4 w-64 max-w-full rounded bg-foreground/[0.03] animate-pulse" />
            <div className="mt-5 flex gap-2 sm:gap-3">
              <div className="h-[42px] min-w-0 flex-1 rounded-lg bg-foreground/[0.04] animate-pulse" />
              <div className="h-[42px] w-[80px] shrink-0 rounded-lg bg-foreground/[0.04] animate-pulse" />
            </div>
          </section>

          <section>
            <div className="h-5 w-40 rounded bg-foreground/[0.05] animate-pulse" />
            <div className="mt-2 mb-6 h-4 w-72 max-w-full rounded bg-foreground/[0.03] animate-pulse" />
            <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center justify-between gap-3 px-2 py-3.5 md:grid md:grid-cols-[30px_1.5fr_1fr_70px] md:gap-4 md:py-4">
                  <div className="hidden md:block h-3 w-5 rounded bg-foreground/[0.04] animate-pulse" />
                  <div className="h-3.5 w-28 rounded bg-foreground/[0.05] animate-pulse" />
                  <div className="h-3.5 w-8 rounded bg-foreground/[0.05] animate-pulse" />
                  <div className="h-7 w-7 rounded-lg bg-foreground/[0.04] animate-pulse md:ms-auto" />
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="flex flex-col min-h-0 space-y-8">
          <section>
            <h2 className="text-base font-semibold text-foreground">{t('addCategory')}</h2>
            <p className="mt-0.5 text-sm text-fg-dim">{t('createCategoryDesc')}</p>

            <div className="mt-5 flex gap-2 sm:gap-3">
              <div className="relative min-w-0 flex-1">
                <input
                  type="text"
                  value={newCategory}
                  maxLength={32}
                  onChange={(e) => setNewCategory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAdd();
                    }
                  }}
                  placeholder={t('egTechnical')}
                  className="h-[42px] w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] ps-4 pe-9 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60"
                />
                {newCategory && (
                  <button
                    type="button"
                    aria-label={tCommon('close')}
                    onClick={() => setNewCategory('')}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-fg-faint hover:text-fg-dim"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={!canAdd || categoryExists}
                onClick={handleAdd}
                className="inline-flex h-[42px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#FF5722] hover:bg-[#F4511E] px-3.5 sm:px-4 text-xs sm:text-sm font-medium text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus size={14} className="shrink-0" />
                <span>{tCommon('add')}</span>
              </button>
            </div>
            {categoryExists && <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{t('categoryAlreadyExists')}</p>}
            {!categoryExists && normalizedNewCategory.length > 0 && normalizedNewCategory.length < 3 && (
              <p className="mt-1.5 text-xs text-fg-dim">{t('useAtLeast3Chars')}</p>
            )}
          </section>

          <TicketCategoriesList categories={categories} onRemoveCategory={removeCategory} />
        </div>
      )}
    </Drawer>
  );
}

export default TicketSettings;
