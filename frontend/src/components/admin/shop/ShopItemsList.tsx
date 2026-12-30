"use client";

import { Settings, Coins, ShoppingCart } from 'lucide-react';
import { RowActionButton, StatusIndicator, EmptyState } from '@/components/ui';
import { ShopItem } from '@/hooks/admin/shop/useAdminShop';
import { useFormatter, useTranslations } from 'next-intl';
import { getLocalizedItemName, getLocalizedItemDescription, getShopIcon } from '@/components/shop/shopUtils';

interface ShopItemsListProps {
  items: ShopItem[];
  onStartEditing: (item: ShopItem) => void;
}

export function ShopItemsList({
  items,
  onStartEditing,
}: ShopItemsListProps) {
  const t = useTranslations('AdminShop');
  const tShop = useTranslations('Shop');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  const formatUnit = (unit?: string) => {
    if (!unit) return '';
    if (unit === 'MB') return 'MB';
    if (unit === '%') return '%';
    if (unit === 'count') return '';
    return unit;
  };

  if (items.length === 0) {
    return <EmptyState icon={ShoppingCart} title={t('noItems')} />;
  }

  return (
    <div className="w-full">
      <div className="hidden gap-4 grid-cols-[2fr_1fr_1fr_1fr_1fr_100px] border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-fg-faint md:grid">
        <span>{tCommon('resource')}</span>
        <span>{t('amount')}</span>
        <span>{tCommon('price')}</span>
        <span>{t('max')}</span>
        <span>{tCommon('status')}</span>
        <span className="text-end">{tCommon('action')}</span>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
        {items.map((item) => {
          const Icon = getShopIcon(item.key || item.name);
          const itemName = getLocalizedItemName(item.key, item.name, tShop);
          const itemDesc = getLocalizedItemDescription(item.key, item.name, tShop);
          const unit = formatUnit(item.unit);
          return (
            <div
              key={item.id || item.key}
              className="flex flex-col gap-3 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] md:grid md:grid-cols-[2fr_1fr_1fr_1fr_1fr_100px] md:gap-4 md:items-center"
            >
              <div className="flex items-start justify-between gap-3 md:contents">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-9 w-9 md:h-10 md:w-10 shrink-0 items-center justify-center text-fg-dim">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground/85 truncate">
                      {itemName}
                    </p>
                    <p className="text-xs text-fg-dim truncate">{itemDesc}</p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 pt-0.5 md:hidden">
                  <StatusIndicator
                    status={item.enabled ? 'enabled' : 'disabled'}
                    label={item.enabled ? tCommon('enabled') : tCommon('disabled')}
                    size="sm"
                    className="uppercase tracking-wide"
                  />
                  <RowActionButton
                    variant="default"
                    onClick={() => onStartEditing(item)}
                    title={tCommon('manage')}
                  >
                    <Settings size={15} />
                  </RowActionButton>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 ps-12 md:contents md:ps-0">
                <div className="min-w-0">
                  <p className="text-[9px] uppercase tracking-wider text-fg-faint md:hidden">{t('amount')}</p>
                  <div className="mt-0.5 flex items-baseline gap-1 tabular-nums md:mt-0">
                    <span className="text-xs sm:text-sm font-medium md:font-normal text-foreground/85">+{format.number(item.amountPerUnit)}</span>
                    {unit && (
                      <span className="text-[10px] sm:text-xs text-fg-dim uppercase tracking-wide">{unit}</span>
                    )}
                  </div>
                </div>

                <div className="min-w-0">
                  <p className="text-[9px] uppercase tracking-wider text-fg-faint md:hidden">{tCommon('price')}</p>
                  <div className="mt-0.5 flex items-center gap-1 tabular-nums md:mt-0">
                    <Coins size={13} strokeWidth={1.5} className="shrink-0 text-fg-secondary" />
                    <span className="text-xs sm:text-sm font-medium md:font-normal text-foreground/85">{format.number(item.pricePerUnit)}</span>
                  </div>
                </div>

                <div className="min-w-0">
                  <p className="text-[9px] uppercase tracking-wider text-fg-faint md:hidden">{t('max')}</p>
                  <span className="mt-0.5 block text-xs sm:text-sm font-medium md:font-normal text-foreground/85 tabular-nums md:mt-0">
                    {format.number(item.maxPerPurchase)}
                  </span>
                </div>
              </div>

              <div className="hidden md:flex items-center">
                <StatusIndicator
                  status={item.enabled ? 'enabled' : 'disabled'}
                  label={item.enabled ? tCommon('enabled') : tCommon('disabled')}
                  size="sm"
                  className="uppercase tracking-wide"
                />
              </div>

              <div className="hidden md:flex justify-end">
                <RowActionButton
                  variant="default"
                  onClick={() => onStartEditing(item)}
                  title={tCommon('manage')}
                >
                  <Settings size={15} />
                </RowActionButton>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
