'use client';

import React from 'react';
import { Loader2, Pencil } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { RowActionButton } from '@/components/ui';
import { PayPalIcon, RazorpayIcon } from '@/components/admin/settings/Shared';
import type { MultiCurrencyCatalogItem } from '@/components/admin/settings/types';

interface AdminBillingCurrencyRowProps {
  item: MultiCurrencyCatalogItem;
  baseCurrency: string;
  savedManual: number | null | undefined;
  isBusy: boolean;
  disabled: boolean;
  cols: string;
  formatRate: (rate: number | null) => string;
  onToggleCurrency: (code: string, checked: boolean) => Promise<void>;
  onEdit: (item: MultiCurrencyCatalogItem) => void;
}

export function AdminBillingCurrencyRow({
  item,
  baseCurrency,
  savedManual,
  isBusy,
  disabled,
  cols,
  formatRate,
  onToggleCurrency,
  onEdit,
}: AdminBillingCurrencyRowProps) {
  const t = useTranslations('AdminSettings.currency');
  const tCommon = useTranslations('Common');

  const isBase = item.code === baseCurrency;
  const hasManual = savedManual !== null && savedManual !== undefined;
  const showRzp = item.razorpaySupported && item.razorpayEnabledForCurrency !== false;
  const showPp = item.paypalSupported && item.paypalEnabledForCurrency !== false;

  return (
    <div
      className={`flex flex-col gap-3 px-4 py-4 sm:px-5 transition-colors hover:bg-foreground/[0.015] lg:grid lg:gap-4 ${cols} lg:items-center`}
    >
      <div className="flex items-start justify-between gap-3 lg:contents">
        <div className="hidden lg:flex items-center">
          <ToggleSwitch
            label={item.code}
            checked={isBase || item.enabled}
            disabled={isBase || disabled || isBusy}
            hideLabel
            compact
            onChange={(val) => void onToggleCurrency(item.code, val)}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-fg-body">{item.code}</span>
            <span className="text-xs text-fg-dim">{item.symbol}</span>
            {isBase && (
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#FF5722]">
                {t('baseBadge')}
              </span>
            )}
          </div>
          <p className="truncate text-[11px] text-fg-subtle">{item.name}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2 lg:hidden">
          <ToggleSwitch
            label={item.code}
            checked={isBase || item.enabled}
            disabled={isBase || disabled || isBusy}
            hideLabel
            compact
            onChange={(val) => void onToggleCurrency(item.code, val)}
          />
          <RowActionButton
            variant="default"
            onClick={() => onEdit(item)}
            disabled={disabled || isBusy}
            title={tCommon('edit')}
          >
            {isBusy ? <Loader2 size={14} className="animate-spin" /> : <Pencil size={14} />}
          </RowActionButton>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 lg:contents">
        <div className="min-w-0 text-xs tabular-nums text-fg-muted lg:text-end">
          <span className="block text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">{t('colLiveRate')}</span>
          <span className="truncate block">{formatRate(item.liveRate)}</span>
        </div>

        <div className="min-w-0 text-xs tabular-nums lg:text-end">
          <span className="block text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">{t('colManualRate')}</span>
          {isBase ? (
            <span className="text-fg-faint">—</span>
          ) : hasManual ? (
            <span className="font-medium text-fg-body">{formatRate(Number(savedManual))}</span>
          ) : (
            <span className="text-fg-faint">{t('autoPlaceholder')}</span>
          )}
        </div>

        <div className="min-w-0 text-xs font-medium tabular-nums text-fg-body lg:text-end">
          <span className="block text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">{t('colEffective')}</span>
          <span className="truncate block">{formatRate(item.effectiveRate)}</span>
        </div>
      </div>

      <div className={`${!showRzp && !showPp ? 'hidden lg:flex' : 'flex'} flex-wrap items-center gap-3 text-xs`}>
        {showRzp && (
          <span className={`inline-flex items-center gap-1.5 ${item.razorpayActive ? 'text-fg-secondary' : 'text-fg-faint opacity-60'}`}>
            <RazorpayIcon size={12} />
            <span>Razorpay</span>
          </span>
        )}
        {showPp && (
          <span className={`inline-flex items-center gap-1.5 ${item.paypalActive ? 'text-fg-secondary' : 'text-fg-faint opacity-60'}`}>
            <PayPalIcon size={12} />
            <span>PayPal</span>
          </span>
        )}
        {!showRzp && !showPp && <span className="text-fg-faint">—</span>}
      </div>

      <div className="hidden lg:flex lg:justify-end">
        <RowActionButton
          variant="default"
          onClick={() => onEdit(item)}
          disabled={disabled || isBusy}
          title={tCommon('edit')}
        >
          {isBusy ? <Loader2 size={14} className="animate-spin" /> : <Pencil size={14} />}
        </RowActionButton>
      </div>
    </div>
  );
}
