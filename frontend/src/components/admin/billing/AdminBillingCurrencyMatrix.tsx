'use client';

import React, { useMemo, useState } from 'react';
import { Search, Loader2, X, Globe, SlidersHorizontal, Pencil } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { EmptyState } from '@/components/ui/EmptyState';
import { RowActionButton } from '@/components/ui';
import { PayPalIcon, RazorpayIcon } from '@/components/admin/settings/Shared';
import type { MultiCurrencyCatalogItem } from '@/components/admin/settings/types';
import { AdminBillingCurrencyDrawer } from './AdminBillingCurrencyDrawer';

type CurrencyFilter = 'all' | 'enabled' | 'razorpay' | 'paypal';

interface AdminBillingCurrencyMatrixProps {
  catalog: MultiCurrencyCatalogItem[];
  baseCurrency: string;
  manualRates?: Record<string, number | null>;
  busyCode: string | null;
  disabled: boolean;
  onToggleCurrency: (code: string, checked: boolean) => Promise<void>;
  onSaveCurrencyConfig: (
    code: string,
    rawValue: string,
    gateways?: { paypal?: boolean; razorpay?: boolean }
  ) => Promise<boolean>;
}

const formatRate = (rate: number | null) =>
  rate !== null ? rate.toFixed(rate < 1 ? 4 : 2) : '—';

export function AdminBillingCurrencyMatrix({
  catalog,
  baseCurrency,
  manualRates,
  busyCode,
  disabled,
  onToggleCurrency,
  onSaveCurrencyConfig,
}: AdminBillingCurrencyMatrixProps) {
  const t = useTranslations('AdminSettings.currency');
  const tCommon = useTranslations('Common');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CurrencyFilter>('all');
  const [editingItem, setEditingItem] = useState<MultiCurrencyCatalogItem | null>(null);
  const [overrideInput, setOverrideInput] = useState('');
  const [gwDraft, setGwDraft] = useState<{ paypal: boolean; razorpay: boolean }>({ paypal: true, razorpay: true });

  const openEditor = (item: MultiCurrencyCatalogItem) => {
    const saved = manualRates?.[item.code];
    setOverrideInput(saved !== null && saved !== undefined ? String(saved) : '');
    setGwDraft({
      paypal: item.paypalSupported && item.paypalEnabledForCurrency !== false,
      razorpay: item.razorpaySupported && item.razorpayEnabledForCurrency !== false,
    });
    setEditingItem(item);
  };

  const closeEditor = () => {
    if (editingItem && busyCode === editingItem.code) return;
    setEditingItem(null);
    setOverrideInput('');
  };

  const buildGatewayPatch = (item: MultiCurrencyCatalogItem) => {
    const patch: { paypal?: boolean; razorpay?: boolean } = {};
    if (item.paypalSupported) patch.paypal = gwDraft.paypal;
    if (item.razorpaySupported) patch.razorpay = gwDraft.razorpay;
    return patch;
  };

  const handleSaveEditor = async () => {
    if (!editingItem) return;
    const ok = await onSaveCurrencyConfig(editingItem.code, overrideInput, buildGatewayPatch(editingItem));
    if (ok) {
      setEditingItem(null);
      setOverrideInput('');
    }
  };

  const handleResetEditor = async () => {
    if (!editingItem) return;
    const ok = await onSaveCurrencyConfig(editingItem.code, '', buildGatewayPatch(editingItem));
    if (ok) {
      setEditingItem(null);
      setOverrideInput('');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      if (filter === 'enabled' && !item.enabled && item.code !== baseCurrency) return false;
      if (filter === 'razorpay' && !item.razorpaySupported) return false;
      if (filter === 'paypal' && !item.paypalSupported) return false;
      if (!q) return true;
      return item.code.toLowerCase().includes(q) || item.name.toLowerCase().includes(q) || item.symbol.toLowerCase().includes(q);
    });
  }, [catalog, search, filter, baseCurrency]);

  const filterOptions: Array<{ value: CurrencyFilter; label: string }> = [
    { value: 'all', label: t('filterAll') },
    { value: 'enabled', label: t('filterEnabled') },
    { value: 'razorpay', label: t('filterRazorpay') },
    { value: 'paypal', label: t('filterPayPal') },
  ];

  const cols = 'lg:grid-cols-[56px_minmax(190px,1.5fr)_95px_125px_95px_170px_64px]';
  const editingHasManual = editingItem
    ? manualRates?.[editingItem.code] !== null && manualRates?.[editingItem.code] !== undefined
    : false;
  const editingBusy = Boolean(editingItem && busyCode === editingItem.code);

  return (
    <div className="space-y-4 pt-2">
      <div>
        <h3 className="text-lg font-semibold text-foreground">{t('matrixTitle', { base: baseCurrency })}</h3>
        <p className="mt-1 text-sm text-fg-dim">{t('matrixDesc')}</p>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-[10px]">
        <div className="relative flex-1 h-[42px] flex items-center gap-[10px] px-[13px] border border-line-subtle rounded-[7px] bg-surface-1 text-fg-faint focus-within:border-line-focus focus-within:bg-surface-3 transition-colors w-full">
          <Search size={15} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full min-w-0 border-0 outline-none bg-transparent text-fg-secondary text-xs placeholder:text-fg-faint"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={tCommon('clearSearch')}
              className="w-[23px] h-[23px] flex-shrink-0 flex items-center justify-center rounded-[5px] text-fg-subtle hover:bg-surface-card hover:text-fg-body transition-colors"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="w-full sm:w-[170px] shrink-0">
          <SelectDropdown
            value={filter}
            options={filterOptions}
            onChange={(v) => setFilter(v as CurrencyFilter)}
            className="w-full"
            buttonClassName="h-[42px] text-xs bg-surface-1 border border-line-subtle text-fg-dim hover:text-fg-secondary hover:bg-surface-3 hover:border-line-focus focus:border-line-focus transition-colors"
            menuClassName="bg-surface-1 border border-line-subtle"
            renderSelected={(opt) => (
              <div className="flex items-center gap-1.5 truncate">
                <SlidersHorizontal size={13} className="text-fg-dim shrink-0" />
                <span className="truncate">{opt?.label}</span>
              </div>
            )}
          />
        </div>
      </div>

      <div className="w-full">
        <div className={`hidden gap-4 lg:grid ${cols} border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/30`}>
          <span>{t('colEnable')}</span>
          <span>{t('colCurrency')}</span>
          <span className="text-end">{t('colLiveRate')}</span>
          <span className="text-end">{t('colManualRate')}</span>
          <span className="text-end">{t('colEffective')}</span>
          <span>{t('colGateways')}</span>
          <span className="text-end">{tCommon('action')}</span>
        </div>

        <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
          {filtered.length === 0 ? (
            <EmptyState icon={Globe} title={t('noMatches')} />
          ) : (
            filtered.map((item) => {
              const isBase = item.code === baseCurrency;
              const isBusy = busyCode === item.code;
              const savedManual = manualRates?.[item.code];
              const hasManual = savedManual !== null && savedManual !== undefined;
              const showRzp = item.razorpaySupported && item.razorpayEnabledForCurrency !== false;
              const showPp = item.paypalSupported && item.paypalEnabledForCurrency !== false;

              return (
                <div
                  key={item.code}
                  className={`grid grid-cols-1 gap-3 px-5 py-4 transition-colors hover:bg-foreground/[0.015] ${cols} lg:items-center`}
                >
                  <div className="flex items-center">
                    <ToggleSwitch
                      label={item.code}
                      checked={isBase || item.enabled}
                      disabled={isBase || disabled || isBusy}
                      hideLabel
                      compact
                      onChange={(val) => void onToggleCurrency(item.code, val)}
                    />
                  </div>

                  <div className="min-w-0">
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

                  <div className="text-xs tabular-nums text-fg-muted lg:text-end">
                    <span className="me-2 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">{t('colLiveRate')}</span>
                    {formatRate(item.liveRate)}
                  </div>

                  <div className="text-xs tabular-nums lg:text-end">
                    <span className="me-2 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">{t('colManualRate')}</span>
                    {isBase ? (
                      <span className="text-fg-faint">—</span>
                    ) : hasManual ? (
                      <span className="font-medium text-fg-body">{formatRate(Number(savedManual))}</span>
                    ) : (
                      <span className="text-fg-faint">{t('autoPlaceholder')}</span>
                    )}
                  </div>

                  <div className="text-xs font-medium tabular-nums text-fg-body lg:text-end">
                    <span className="me-2 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">{t('colEffective')}</span>
                    {formatRate(item.effectiveRate)}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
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

                  <div className="flex lg:justify-end">
                    <RowActionButton
                      variant="default"
                      onClick={() => openEditor(item)}
                      disabled={disabled || isBusy}
                      title={tCommon('edit')}
                    >
                      {isBusy ? <Loader2 size={14} className="animate-spin" /> : <Pencil size={14} />}
                    </RowActionButton>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <AdminBillingCurrencyDrawer
        item={editingItem}
        baseCurrency={baseCurrency}
        isBase={Boolean(editingItem && editingItem.code === baseCurrency)}
        overrideInput={overrideInput}
        gatewayDraft={gwDraft}
        hasManual={editingHasManual}
        busy={editingBusy}
        formatRate={formatRate}
        onChangeInput={setOverrideInput}
        onToggleGateway={(gw, val) => setGwDraft((prev) => ({ ...prev, [gw]: val }))}
        onClose={closeEditor}
        onSave={handleSaveEditor}
        onReset={handleResetEditor}
      />
    </div>
  );
}
