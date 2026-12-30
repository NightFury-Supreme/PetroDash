"use client";
import React, { useState } from 'react';
import { Loader2, Save, Ban, Check } from 'lucide-react';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';
import { ShopItem } from '@/hooks/admin/shop/useAdminShop';
import { Drawer } from '@/components/ui/Drawer';
import { getLocalizedItemName } from '@/components/shop/shopUtils';

interface EditShopItemDrawerProps {
  item: ShopItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (itemId: string, updates: Partial<ShopItem>) => Promise<void>;
  saving: boolean;
}

interface ShopItemFormState {
  amountPerUnit: string;
  pricePerUnit: string;
  enabled: boolean;
  maxPerPurchase: string;
}

function parseNonNegativeNumber(raw: string): number | null {
  if (raw.trim() === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

function parseNonNegativeInteger(raw: string): number | null {
  const num = parseNonNegativeNumber(raw);
  if (num === null || !Number.isInteger(num)) return null;
  return num;
}

export function EditShopItemDrawer({
  item,
  isOpen,
  onClose,
  onSave,
  saving,
}: EditShopItemDrawerProps) {
  const [formData, setFormData] = useState<ShopItemFormState>({
    amountPerUnit: '',
    pricePerUnit: '',
    enabled: false,
    maxPerPurchase: '',
  });
  const { showSuccess, showError } = useToast();
  const t = useTranslations('AdminShop');
  const tShop = useTranslations('Shop');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');

  const [prevItem, setPrevItem] = useState<ShopItem | null>(null);
  if (prevItem !== item) {
    setPrevItem(item);
    if (item) {
      setFormData({
        amountPerUnit: String(item.amountPerUnit ?? ''),
        pricePerUnit: String(item.pricePerUnit ?? ''),
        enabled: Boolean(item.enabled),
        maxPerPurchase: String(item.maxPerPurchase ?? ''),
      });
    }
  }

  if (!isOpen || !item) return null;

  const itemName = getLocalizedItemName(item.key, item.name, tShop);
  const parsedAmount = parseNonNegativeNumber(formData.amountPerUnit);
  const parsedPrice = parseNonNegativeNumber(formData.pricePerUnit);
  const parsedMax = parseNonNegativeInteger(formData.maxPerPurchase);

  const amountError = parsedAmount === null ? t('invalidNumber') : null;
  const priceError = parsedPrice === null ? t('invalidNumber') : null;
  const maxError = parsedMax === null ? t('invalidInteger') : null;
  const isInvalid = Boolean(amountError || priceError || maxError);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('editItem', { name: itemName })}
      subtitle={t('editItemDescription', { name: itemName })}
      footer={
        formData.enabled ? (
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                try {
                  await onSave(item.id, { enabled: false });
                  setFormData((prev) => ({ ...prev, enabled: false }));
                  showSuccess(t('itemDisabled', { name: itemName }));
                  onClose();
                } catch (e: unknown) {
                  const msg = e instanceof Error ? e.message : 'ERR_INTERNAL_SERVER';
                  showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : msg);
                }
              }}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-red-500/10 border border-red-500/20 px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-red-500 hover:bg-red-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin shrink-0" /> : <Ban className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />}
              <span>{tCommon('disable')}</span>
            </button>
            <button
              type="button"
              disabled={saving || isInvalid}
              onClick={async () => {
                if (parsedAmount === null || parsedPrice === null || parsedMax === null) return;
                try {
                  await onSave(item.id, {
                    amountPerUnit: parsedAmount,
                    pricePerUnit: parsedPrice,
                    enabled: formData.enabled,
                    maxPerPurchase: parsedMax,
                  });
                  showSuccess(t('itemSaved', { name: itemName }));
                  onClose();
                } catch (e: unknown) {
                  const msg = e instanceof Error ? e.message : 'ERR_INTERNAL_SERVER';
                  showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : msg);
                }
              }}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] border border-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white hover:bg-[#F4511E] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin shrink-0" /> : <Save className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />}
              <span>{tCommon('saveChanges')}</span>
            </button>
          </div>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                try {
                  await onSave(item.id, { enabled: true });
                  setFormData((prev) => ({ ...prev, enabled: true }));
                  showSuccess(t('itemEnabled', { name: itemName }));
                  onClose();
                } catch (e: unknown) {
                  const msg = e instanceof Error ? e.message : 'ERR_INTERNAL_SERVER';
                  showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : msg);
                }
              }}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] border border-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white hover:bg-[#F4511E] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin shrink-0" /> : <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />}
              <span>{t('enableItem')}</span>
            </button>
          </div>
        )
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">{t('amountPerUnit')}</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={formData.amountPerUnit}
              onChange={(e) => setFormData((prev) => ({ ...prev, amountPerUnit: e.target.value }))}
              className={`w-full bg-surface-5 border rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none transition-colors disabled:opacity-50 ${
                amountError ? 'border-red-500/60 focus:border-red-500' : 'border-line-subtle focus:border-[#FF5722]/50'
              }`}
              required
            />
            {amountError && <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">{amountError}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">{t('pricePerUnit')}</label>
            <input
              type="number"
              min="0"
              step="1"
              value={formData.pricePerUnit}
              onChange={(e) => setFormData((prev) => ({ ...prev, pricePerUnit: e.target.value }))}
              className={`w-full bg-surface-5 border rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none transition-colors disabled:opacity-50 ${
                priceError ? 'border-red-500/60 focus:border-red-500' : 'border-line-subtle focus:border-[#FF5722]/50'
              }`}
              required
            />
            {priceError && <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">{priceError}</p>}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">{t('maxPerPurchase')}</label>
          <input
            type="number"
            min="0"
            step="1"
            value={formData.maxPerPurchase}
            onChange={(e) => setFormData((prev) => ({ ...prev, maxPerPurchase: e.target.value }))}
            className={`w-full bg-surface-5 border rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none transition-colors disabled:opacity-50 ${
              maxError ? 'border-red-500/60 focus:border-red-500' : 'border-line-subtle focus:border-[#FF5722]/50'
            }`}
            required
          />
          {maxError && <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">{maxError}</p>}
          <p className="text-[11px] text-fg-faint mt-2">{t('maxPerPurchaseDescription')}</p>
        </div>
      </div>
    </Drawer>
  );
}
