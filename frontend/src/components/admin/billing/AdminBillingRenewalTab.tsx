'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { RefreshCw, Crown, CalendarDays, Coins, Clock } from 'lucide-react';
import { SettingsRow } from '@/components/admin/settings/Shared';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { formatCoins, type BillingConfig, type BillingRenewalConfig } from '@/utils/billing';

interface AdminBillingRenewalTabProps {
  billing: BillingConfig;
  saving: boolean;
  onSave: (renewal: BillingRenewalConfig) => Promise<boolean>;
}

export function AdminBillingRenewalTab({ billing, saving, onSave }: AdminBillingRenewalTabProps) {
  const t = useTranslations('AdminBilling');
  const tDashboard = useTranslations('Dashboard');
  const locale = useLocale();
  const [renewal, setRenewal] = useState<BillingRenewalConfig>(billing.renewal);
  const [prevRenewal, setPrevRenewal] = useState<BillingRenewalConfig>(billing.renewal);

  if (prevRenewal !== billing.renewal) {
    setPrevRenewal(billing.renewal);
    setRenewal(billing.renewal);
  }

  const updateToggle = async (key: 'enabled' | 'exemptPremiumUsers', value: boolean) => {
    const next = { ...renewal, [key]: value };
    setRenewal(next);
    await onSave(next);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t('renewal.title')}</h2>
        <p className="mt-1 text-sm text-fg-dim">{t('renewal.subtitle')}</p>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
        <div className="px-4 sm:px-5 py-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center text-fg-secondary"><RefreshCw size={16} /></div>
            <div className="min-w-0 flex-1">
              <ToggleSwitch
                label={t('renewal.enabled')}
                description={t('renewal.enabledDesc')}
                checked={renewal.enabled}
                disabled={saving}
                onChange={(v) => void updateToggle('enabled', v)}
              />
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center text-fg-secondary"><Crown size={16} /></div>
            <div className="min-w-0 flex-1">
              <ToggleSwitch
                label={t('renewal.exemptPremium')}
                description={t('renewal.exemptPremiumDesc')}
                checked={renewal.exemptPremiumUsers}
                disabled={saving}
                onChange={(v) => void updateToggle('exemptPremiumUsers', v)}
              />
            </div>
          </div>
        </div>

        <SettingsRow
          icon={<CalendarDays />}
          label={t('renewal.intervalHours')}
          description={t('renewal.intervalHoursDesc')}
          displayValue={`${renewal.intervalHours}h`}
          onSave={async () => { await onSave(renewal); }}
        >
          <input
            type="number"
            min="1"
            max="8760"
            step="1"
            disabled={saving}
            value={renewal.intervalHours}
            onChange={(e) => setRenewal((r) => ({ ...r, intervalHours: Math.max(1, Math.floor(Number(e.target.value))) }))}
            className="h-9 w-full max-w-md rounded-lg border border-line bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/60"
          />
        </SettingsRow>

        <SettingsRow
          icon={<Coins />}
          label={t('renewal.costCoins')}
          description={t('renewal.costCoinsDesc')}
          displayValue={renewal.costCoins > 0 ? `${formatCoins(renewal.costCoins, locale)} ${tDashboard('billing.coins')}` : t('renewal.free')}
          onSave={async () => { await onSave(renewal); }}
        >
          <input
            type="number"
            min="0"
            max="1000000"
            step="0.01"
            disabled={saving}
            value={renewal.costCoins}
            onChange={(e) => setRenewal((r) => ({ ...r, costCoins: Math.max(0, Number(e.target.value)) }))}
            className="h-9 w-full max-w-md rounded-lg border border-line bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/60"
          />
        </SettingsRow>

        <SettingsRow
          icon={<Clock />}
          label={t('renewal.graceHours')}
          description={t('renewal.graceHoursDesc')}
          displayValue={`${renewal.graceHours}h`}
          onSave={async () => { await onSave(renewal); }}
        >
          <input
            type="number"
            min="0"
            max="720"
            step="1"
            disabled={saving}
            value={renewal.graceHours}
            onChange={(e) => setRenewal((r) => ({ ...r, graceHours: Math.max(0, Math.floor(Number(e.target.value))) }))}
            className="h-9 w-full max-w-md rounded-lg border border-line bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/60"
          />
        </SettingsRow>
      </div>
    </div>
  );
}
