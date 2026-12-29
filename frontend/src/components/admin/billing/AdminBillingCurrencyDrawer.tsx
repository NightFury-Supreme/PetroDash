'use client';

import React from 'react';
import { Globe, Loader2, RotateCcw, ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Drawer } from '@/components/ui/Drawer';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { PayPalIcon, RazorpayIcon } from '@/components/admin/settings/Shared';
import type { MultiCurrencyCatalogItem } from '@/components/admin/settings/types';

interface AdminBillingCurrencyDrawerProps {
  item: MultiCurrencyCatalogItem | null;
  baseCurrency: string;
  isBase: boolean;
  overrideInput: string;
  gatewayDraft: { paypal: boolean; razorpay: boolean };
  hasManual: boolean;
  busy: boolean;
  formatRate: (rate: number | null) => string;
  onChangeInput: (val: string) => void;
  onToggleGateway: (gw: 'paypal' | 'razorpay', val: boolean) => void;
  onClose: () => void;
  onSave: () => Promise<void>;
  onReset: () => Promise<void>;
}

export function AdminBillingCurrencyDrawer({
  item,
  baseCurrency,
  isBase,
  overrideInput,
  gatewayDraft,
  hasManual,
  busy,
  formatRate,
  onChangeInput,
  onToggleGateway,
  onClose,
  onSave,
  onReset,
}: AdminBillingCurrencyDrawerProps) {
  const t = useTranslations('AdminSettings.currency');
  const tCommon = useTranslations('Common');
  const tSettings = useTranslations('AdminSettings');

  return (
    <Drawer
      isOpen={Boolean(item)}
      onClose={onClose}
      title={item ? `${item.code} · ${item.symbol}` : ''}
      subtitle={item?.name}
      icon={<Globe className="text-fg-secondary" size={20} />}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {!isBase && hasManual ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onReset()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3.5 py-2 text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground disabled:opacity-50"
            >
              <RotateCcw size={14} />
              {t('resetRate')}
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground disabled:opacity-50"
            >
              {tCommon('cancel')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onSave()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF5722] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#E64D1F] disabled:opacity-50"
            >
              {busy ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <>
                  {tCommon('saveChanges')}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      }
    >
      {item && (
        <div className="flex flex-col gap-8 font-sans">
          <section className="border-b border-foreground/[0.07] pb-5">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-fg-body">
                  {item.code} <span className="font-normal text-fg-dim">{item.symbol}</span>
                </h2>
                <p className="mt-0.5 text-[11px] text-fg-dim">
                  {isBase ? t('baseBadge') : item.name}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[9px] uppercase tracking-[0.1em] text-fg-faint">{t('colEffective')}</p>
                <p className="mt-0.5 text-xl font-semibold tracking-tight text-foreground tabular-nums">
                  {formatRate(item.effectiveRate)}
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
                {t('ratesSummary')}
              </p>
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-fg-subtle">{t('colLiveRate')}</span>
                  <span className="font-medium text-fg-secondary tabular-nums">
                    1 {baseCurrency} = {formatRate(item.liveRate)} {item.code}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-fg-subtle">{t('colEffective')}</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    1 {baseCurrency} = {formatRate(item.effectiveRate)} {item.code}
                  </span>
                </div>
              </div>
            </div>

            {!isBase && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="fx-manual-rate" className="text-xs font-medium text-fg-dim">
                    {t('colManualRate')}
                  </label>
                  <span className="text-[10px] text-fg-ghost">{t('autoPlaceholder')}</span>
                </div>
                <input
                  id="fx-manual-rate"
                  type="number"
                  step="any"
                  min="0"
                  value={overrideInput}
                  disabled={busy}
                  placeholder={t('autoPlaceholder')}
                  onChange={(e) => onChangeInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void onSave(); }}
                  className="h-11 w-full rounded-lg border border-line-subtle bg-surface-4 px-4 text-[13px] tabular-nums text-foreground placeholder:text-fg-faint outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-surface-3 disabled:opacity-50"
                />
              </div>
            )}

            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
                {t('colGateways')}
              </p>
              <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
                <div className="flex items-center gap-3">
                  <RazorpayIcon size={15} className="shrink-0 text-fg-secondary" />
                  <div className="flex-1">
                    <ToggleSwitch
                      label={tSettings('razorpay')}
                      description={!item.razorpaySupported ? t('gatewayUnsupported') : !item.razorpayActive && item.razorpayEnabledForCurrency !== false ? t('gatewayGlobalOff') : undefined}
                      checked={item.razorpaySupported && gatewayDraft.razorpay}
                      disabled={busy || !item.razorpaySupported}
                      onChange={(val) => onToggleGateway('razorpay', val)}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <PayPalIcon size={15} className="shrink-0 text-fg-secondary" />
                  <div className="flex-1">
                    <ToggleSwitch
                      label={tSettings('paypal')}
                      description={!item.paypalSupported ? t('gatewayUnsupported') : !item.paypalActive && item.paypalEnabledForCurrency !== false ? t('gatewayGlobalOff') : undefined}
                      checked={item.paypalSupported && gatewayDraft.paypal}
                      disabled={busy || !item.paypalSupported}
                      onChange={(val) => onToggleGateway('paypal', val)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </Drawer>
  );
}
