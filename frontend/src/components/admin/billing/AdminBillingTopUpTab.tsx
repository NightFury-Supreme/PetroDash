'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Coins, ArrowDownToLine, ArrowUpToLine, ListFilter } from 'lucide-react';
import { SettingsRow } from '@/components/admin/settings/Shared';
import { useToast } from '@/components/ui/ToastProvider';
import { roundCoins, type BillingConfig, type BillingTopUpConfig } from '@/utils/billing';

interface AdminBillingTopUpTabProps {
  billing: BillingConfig;
  currency: string;
  saving: boolean;
  onSave: (topUp: BillingTopUpConfig) => Promise<boolean>;
}

export function AdminBillingTopUpTab({ billing, currency, saving, onSave }: AdminBillingTopUpTabProps) {
  const t = useTranslations('AdminBilling');
  const tDashboard = useTranslations('Dashboard');
  const { showError } = useToast();
  const [topUp, setTopUp] = useState<BillingTopUpConfig>(billing.topUp);
  const [rateText, setRateText] = useState<string>(String(billing.topUp.creditsPerCurrencyUnit));
  const [minText, setMinText] = useState<string>(String(billing.topUp.minAmount));
  const [maxText, setMaxText] = useState<string>(String(billing.topUp.maxAmount));
  const [presetText, setPresetText] = useState<string>(billing.topUp.presetAmounts.join(', '));
  const [prevTopUp, setPrevTopUp] = useState<BillingTopUpConfig>(billing.topUp);

  if (prevTopUp !== billing.topUp) {
    setPrevTopUp(billing.topUp);
    setTopUp(billing.topUp);
    setRateText(String(billing.topUp.creditsPerCurrencyUnit));
    setMinText(String(billing.topUp.minAmount));
    setMaxText(String(billing.topUp.maxAmount));
    setPresetText(billing.topUp.presetAmounts.join(', '));
  }

  const parsePositive = (raw: string): number | null => {
    if (!raw.trim()) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? roundCoins(n) : null;
  };

  const validateAndSave = async (next: BillingTopUpConfig) => {
    if (!Number.isFinite(next.creditsPerCurrencyUnit) || next.creditsPerCurrencyUnit <= 0) {
      showError(t('saveError'));
      return;
    }
    if (!Number.isFinite(next.minAmount) || next.minAmount <= 0) {
      showError(t('saveError'));
      return;
    }
    if (!Number.isFinite(next.maxAmount) || next.maxAmount <= 0 || next.minAmount > next.maxAmount) {
      showError(t('saveError'));
      return;
    }
    await onSave(next);
  };

  const parsePresets = () => {
    const nums = presetText
      .split(',')
      .map((s) => roundCoins(Number(s.trim())))
      .filter((n) => Number.isFinite(n) && n > 0)
      .slice(0, 8);
    return nums.length > 0 ? nums : topUp.presetAmounts;
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t('topup.title')}</h2>
        <p className="mt-1 text-sm text-fg-dim">{t('topup.subtitle')}</p>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
        <SettingsRow
          icon={<Coins />}
          label={t('topup.rateLabel', { currency })}
          description={t('topup.rateDesc')}
          displayValue={`${topUp.creditsPerCurrencyUnit} ${tDashboard('billing.coins')} / 1 ${currency}`}
          onSave={async () => {
            const parsed = parsePositive(rateText);
            if (parsed === null) {
              showError(t('saveError'));
              return;
            }
            const next = { ...topUp, creditsPerCurrencyUnit: parsed };
            setTopUp(next);
            await validateAndSave(next);
          }}
        >
          <input
            type="number"
            min="0.01"
            step="0.01"
            disabled={saving}
            value={rateText}
            onChange={(e) => setRateText(e.target.value)}
            className="h-9 w-full max-w-md rounded-lg border border-line bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/60"
          />
        </SettingsRow>

        <SettingsRow
          icon={<ArrowDownToLine />}
          label={t('topup.minLabel', { currency })}
          description={t('topup.minDesc')}
          displayValue={`${topUp.minAmount} ${currency}`}
          onSave={async () => {
            const parsed = parsePositive(minText);
            if (parsed === null) {
              showError(t('saveError'));
              return;
            }
            const next = { ...topUp, minAmount: parsed };
            setTopUp(next);
            await validateAndSave(next);
          }}
        >
          <input
            type="number"
            min="0.01"
            step="0.01"
            disabled={saving}
            value={minText}
            onChange={(e) => setMinText(e.target.value)}
            className="h-9 w-full max-w-md rounded-lg border border-line bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/60"
          />
        </SettingsRow>

        <SettingsRow
          icon={<ArrowUpToLine />}
          label={t('topup.maxLabel', { currency })}
          description={t('topup.maxDesc')}
          displayValue={`${topUp.maxAmount} ${currency}`}
          onSave={async () => {
            const parsed = parsePositive(maxText);
            if (parsed === null) {
              showError(t('saveError'));
              return;
            }
            const next = { ...topUp, maxAmount: parsed };
            setTopUp(next);
            await validateAndSave(next);
          }}
        >
          <input
            type="number"
            min="0.01"
            step="0.01"
            disabled={saving}
            value={maxText}
            onChange={(e) => setMaxText(e.target.value)}
            className="h-9 w-full max-w-md rounded-lg border border-line bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/60"
          />
        </SettingsRow>

        <SettingsRow
          icon={<ListFilter />}
          label={t('topup.presetsLabel')}
          description={t('topup.presetsDesc')}
          displayValue={topUp.presetAmounts.map((n) => `${n} ${currency}`).join(' · ')}
          onSave={async () => {
            const parsed = parsePresets();
            await validateAndSave({ ...topUp, presetAmounts: parsed });
          }}
        >
          <input
            type="text"
            disabled={saving}
            value={presetText}
            onChange={(e) => setPresetText(e.target.value)}
            placeholder="5, 10, 25, 50, 100"
            className="h-9 w-full max-w-md rounded-lg border border-line bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/60"
          />
        </SettingsRow>
      </div>
    </div>
  );
}
