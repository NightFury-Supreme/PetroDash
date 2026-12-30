'use client';

import React, { useState } from 'react';
import { Coins, Globe, RefreshCw, Percent, Calculator, Compass, Clock, Loader2 } from 'lucide-react';
import { useTranslations, useFormatter } from 'next-intl';
import { SettingsRow } from '@/components/admin/settings/Shared';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';
import { useAdminTabSettings } from '@/hooks/admin/settings';
import { invalidateCheckoutCurrencyCache } from '@/hooks/useCheckoutCurrency';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useToast } from '@/components/ui/ToastProvider';
import type { MultiCurrencySettings, Settings } from '@/components/admin/settings/types';
import { AdminBillingCurrencyMatrix } from './AdminBillingCurrencyMatrix';

const DEFAULT_LOCALIZATION_SETTINGS: Partial<Settings> = {
  localization: { currency: 'USD', timezone: 'UTC' },
};

const FALLBACK_CURRENCY_CODES = [
  ['USD', 'US Dollar'], ['INR', 'Indian Rupee'], ['EUR', 'Euro'], ['GBP', 'British Pound'], ['CAD', 'Canadian Dollar'], ['AUD', 'Australian Dollar'],
  ['SGD', 'Singapore Dollar'], ['AED', 'UAE Dirham'], ['SAR', 'Saudi Riyal'], ['JPY', 'Japanese Yen'], ['CNY', 'Chinese Yuan'], ['KRW', 'South Korean Won'],
  ['CHF', 'Swiss Franc'], ['NZD', 'New Zealand Dollar'], ['SEK', 'Swedish Krona'], ['NOK', 'Norwegian Krone'], ['DKK', 'Danish Krone'], ['PLN', 'Polish Złoty'],
  ['CZK', 'Czech Koruna'], ['HUF', 'Hungarian Forint'], ['RON', 'Romanian Leu'], ['TRY', 'Turkish Lira'], ['BRL', 'Brazilian Real'], ['MXN', 'Mexican Peso'],
  ['ZAR', 'South African Rand'], ['EGP', 'Egyptian Pound'], ['ILS', 'Israeli Shekel'], ['HKD', 'Hong Kong Dollar'], ['TWD', 'New Taiwan Dollar'], ['MYR', 'Malaysian Ringgit'],
  ['PHP', 'Philippine Peso'], ['THB', 'Thai Baht'], ['IDR', 'Indonesian Rupiah'], ['VND', 'Vietnamese Dong'],
];

interface AdminBillingCurrenciesTabProps {
  onCurrencyChanged?: () => void;
}

export function AdminBillingCurrenciesTab({ onCurrencyChanged }: AdminBillingCurrenciesTabProps) {
  const t = useTranslations('AdminSettings.currency');
  const tSettings = useTranslations('AdminSettings');
  const tBackend = useTranslations('BackendErrors');
  const format = useFormatter();
  const { showSuccess, showError } = useToast();

  const { formData, loading, saving, updateFormData, saveSection } = useAdminTabSettings<Partial<Settings>>(
    'localization',
    DEFAULT_LOCALIZATION_SETTINGS
  );

  const [markupDraft, setMarkupDraft] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  if (loading) {
    return <AdminSettingsTabSkeleton rows={6} />;
  }

  const localization = formData.localization || { currency: 'USD', timezone: 'UTC' };
  const mc: MultiCurrencySettings = localization.multiCurrency || {};
  const baseCurrency = (localization.currency || mc.baseCurrency || 'USD').toUpperCase();
  const catalog = mc.catalog || [];
  const busy = saving;
  const currencyOptions = catalog.length > 0
    ? catalog.map((c) => ({ value: c.code, label: `${c.code} - ${c.name}` }))
    : FALLBACK_CURRENCY_CODES.map(([code, name]) => ({ value: code, label: `${code} - ${name}` }));
  const enabledCount = catalog.length > 0
    ? catalog.filter((c) => c.enabled || c.code === baseCurrency).length
    : (mc.enabledCurrencies?.length || 1);
  const displayedMarkup = markupDraft ?? String(mc.fxMarkupPercent ?? 0);

  const patchMc = async (patch: Partial<MultiCurrencySettings>) => {
    await saveSection(
      { localization: { currency: baseCurrency, timezone: localization.timezone || 'UTC', multiCurrency: patch } },
      tSettings('localizationSettingsUpdated')
    );
  };

  const handleBaseCurrencyChange = async (nextCurrency: string) => {
    await saveSection(
      { localization: { currency: nextCurrency, timezone: localization.timezone || 'UTC' } },
      tSettings('localizationSettingsUpdated')
    );
    window.dispatchEvent(new CustomEvent('billing:update'));
    onCurrencyChanged?.();
  };

  const handleRefreshRates = async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    setRefreshing(true);
    try {
      const res = await fetchWithRetry(createApiUrl('/api/admin/settings/localization/refresh-rates').toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ force: true, baseCurrency }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code = extractApiErrorCode(data, 'ERR_FX_REFRESH_FAILED');
        throw new Error(tBackend.has(code) ? tBackend(code) : t('refreshFailed'));
      }
      if (data?.multiCurrency) updateFormData('localization.multiCurrency', data.multiCurrency);
      invalidateCheckoutCurrencyCache();
      showSuccess(t('refreshSuccess', { count: Number(data?.result?.count || 0) }));
    } catch (err) {
      showError(err instanceof Error ? err.message : t('refreshFailed'));
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggleCurrency = async (code: string, checked: boolean) => {
    if (code === baseCurrency) return;
    setBusyCode(code);
    try {
      const current = new Set(mc.enabledCurrencies || [baseCurrency]);
      if (checked) current.add(code);
      else current.delete(code);
      current.add(baseCurrency);
      await patchMc({ enabledCurrencies: [...current] });
    } finally {
      setBusyCode(null);
    }
  };

  const handleSaveCurrencyConfig = async (
    code: string,
    rawValue: string,
    gateways?: { paypal?: boolean; razorpay?: boolean }
  ): Promise<boolean> => {
    const isBase = code === baseCurrency;
    const trimmed = rawValue.trim();
    const patch: Partial<MultiCurrencySettings> = {};
    if (!isBase) {
      if (!trimmed) {
        patch.manualRates = { [code]: null };
      } else {
        const num = Number(trimmed);
        if (!Number.isFinite(num) || num <= 0) {
          showError(t('invalidRate'));
          return false;
        }
        patch.manualRates = { [code]: num };
      }
    }
    if (gateways) {
      patch.currencyGateways = { [code]: gateways };
    }
    if (!patch.manualRates && !patch.currencyGateways) return true;
    setBusyCode(code);
    try {
      await patchMc(patch);
      return true;
    } finally {
      setBusyCode(null);
    }
  };

  const updatedLabel = mc.ratesUpdatedAt
    ? format.dateTime(new Date(mc.ratesUpdatedAt), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : t('neverUpdated');

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t('sectionTitle')}</h2>
        <p className="mt-1 text-sm text-fg-dim">{t('sectionDesc')}</p>
      </div>

      <section className="grid grid-cols-2 border-y border-foreground/[0.06] lg:grid-cols-4">
        <KpiCell icon={Coins} label={tSettings('siteCurrency')} value={baseCurrency} />
        <KpiCell icon={Globe} label={t('filterEnabled')} value={catalog.length > 0 ? `${enabledCount} / ${catalog.length}` : String(enabledCount)} />
        <KpiCell icon={Percent} label={t('fxMarkup')} value={`${mc.fxMarkupPercent ?? 0}%`} />
        <KpiCell icon={Clock} label={t('lastUpdated')} value={updatedLabel} />
      </section>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
        <SettingsRow icon={<Coins />} label={tSettings('siteCurrency')} description={tSettings('siteCurrencyDesc')}>
          <SelectDropdown
            value={baseCurrency}
            onChange={(val) => handleBaseCurrencyChange(val)}
            disabled={busy}
            options={currencyOptions}
            className="w-full max-w-md"
            buttonClassName="h-[42px] px-4 text-sm bg-surface-1 border border-line-subtle text-fg-secondary hover:text-foreground hover:bg-surface-3 hover:border-line-focus focus:border-line-focus transition-colors"
            menuClassName="bg-surface-1 border border-line-subtle max-h-[260px]"
          />
        </SettingsRow>

        <div className="px-4 sm:px-5 py-3 transition hover:bg-foreground/[0.02]">
          <div className="flex items-start sm:items-center gap-3">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center text-fg-secondary"><Globe size={16} /></div>
            <div className="min-w-0 flex-1"><ToggleSwitch label={t('enableMultiCurrency')} description={t('enableMultiCurrencyDesc')} checked={mc.enabled !== false} disabled={busy} onChange={(val) => void patchMc({ enabled: val })} /></div>
          </div>
        </div>
        <div className="px-4 sm:px-5 py-3 transition hover:bg-foreground/[0.02]">
          <div className="flex items-start sm:items-center gap-3">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center text-fg-secondary"><Compass size={16} /></div>
            <div className="min-w-0 flex-1"><ToggleSwitch label={t('countryDetection')} description={t('countryDetectionDesc')} checked={mc.countryDetection !== false} disabled={busy} onChange={(val) => void patchMc({ countryDetection: val })} /></div>
          </div>
        </div>

        <SettingsRow
          icon={<Percent />}
          label={t('fxMarkup')}
          description={t('fxMarkupDesc')}
          displayValue={`${mc.fxMarkupPercent ?? 0}%`}
          onSave={async () => {
            const num = Number(displayedMarkup);
            if (!Number.isFinite(num) || num < 0 || num > 25) {
              showError(t('invalidMarkup'));
              throw new Error('ERR_INVALID_MARKUP');
            }
            await patchMc({ fxMarkupPercent: num });
            setMarkupDraft(null);
          }}
        >
          <input
            type="number"
            min="0"
            max="25"
            step="0.1"
            value={displayedMarkup}
            disabled={busy}
            onChange={(e) => setMarkupDraft(e.target.value)}
            className="h-9 w-full max-w-md rounded-lg border border-line bg-surface-1 px-3 text-sm tabular-nums text-fg-secondary outline-none focus:border-[#FF5722]/60"
          />
        </SettingsRow>

        <SettingsRow icon={<Calculator />} label={t('roundingMode')} description={t('roundingModeDesc')}>
          <SelectDropdown
            value={mc.roundingMode || 'standard'}
            onChange={(val) => void patchMc({ roundingMode: val as 'standard' | 'nearest_integer' | 'ending_99' })}
            disabled={busy}
            options={[
              { value: 'standard', label: t('roundingStandard') },
              { value: 'nearest_integer', label: t('roundingInteger') },
              { value: 'ending_99', label: t('roundingEnding99') },
            ]}
            className="w-full max-w-md"
            buttonClassName="h-[42px] px-4 text-sm bg-surface-1 border border-line-subtle text-fg-secondary hover:text-foreground hover:bg-surface-3 hover:border-line-focus transition-colors"
            menuClassName="bg-surface-1 border border-line-subtle"
          />
        </SettingsRow>
      </div>

      <section className="space-y-4 pt-2">
        <div>
          <h3 className="text-lg font-semibold text-foreground">{t('ratesSectionTitle')}</h3>
          <p className="mt-1 text-sm text-fg-dim">{t('ratesSectionDesc')}</p>
        </div>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
          <div className="px-4 sm:px-5 py-3 transition hover:bg-foreground/[0.02]">
            <div className="flex items-start sm:items-center gap-3">
              <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center text-fg-secondary"><Clock size={16} /></div>
              <div className="min-w-0 flex-1"><ToggleSwitch label={t('autoUpdateRates')} description={t('autoUpdateRatesDesc', { updated: updatedLabel, source: mc.ratesSource || 'open.er-api.com' })} checked={mc.autoUpdateRates !== false} disabled={busy} onChange={(val) => void patchMc({ autoUpdateRates: val })} /></div>
            </div>
          </div>

          <SettingsRow icon={<RefreshCw />} label={t('refreshRowTitle')} description={t('refreshRowDesc', { updated: updatedLabel, source: mc.ratesSource || 'open.er-api.com' })}>
            <button
              type="button"
              onClick={() => void handleRefreshRates()}
              disabled={refreshing || busy}
              className="flex h-[42px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-line-subtle bg-surface-1 px-4 text-sm text-fg-secondary transition-colors hover:border-line-focus hover:bg-surface-3 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {refreshing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              {t('refreshNow')}
            </button>
          </SettingsRow>
        </div>
      </section>

      {catalog.length > 0 && (
        <AdminBillingCurrencyMatrix
          catalog={catalog}
          baseCurrency={baseCurrency}
          manualRates={mc.manualRates}
          busyCode={busyCode}
          disabled={busy}
          onToggleCurrency={handleToggleCurrency}
          onSaveCurrencyConfig={handleSaveCurrencyConfig}
        />
      )}
    </div>
  );
}

function KpiCell({ icon: Icon, label, value }: { icon: typeof Coins; label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 border-b border-foreground/[0.06] px-3.5 py-3.5 odd:border-e [&:nth-last-child(-n+2)]:border-b-0 sm:px-5 sm:py-4 lg:border-b-0 lg:border-e lg:last:border-e-0">
      <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-fg-dim truncate">
        <Icon size={12} className="shrink-0" /> <span className="truncate">{label}</span>
      </span>
      <span className="truncate text-base sm:text-lg font-semibold text-foreground tabular-nums">{value}</span>
    </div>
  );
}
