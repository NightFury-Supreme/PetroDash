'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Cpu, MemoryStick, HardDrive, Archive, Database, Network } from 'lucide-react';
import { SettingsRow } from '@/components/admin/settings/Shared';
import { formatCoins, type BillingConfig, type BillingRates } from '@/utils/billing';

interface AdminBillingRatesTabProps {
  billing: BillingConfig;
  saving: boolean;
  onSave: (rates: BillingRates) => Promise<boolean>;
}

const RATE_ITEMS: Array<[keyof BillingRates, string, typeof Cpu]> = [
  ['memoryPerGb', 'rateMemory', MemoryStick],
  ['cpuPer100Percent', 'rateCpu', Cpu],
  ['diskPerGb', 'rateDisk', HardDrive],
  ['backups', 'rateBackups', Archive],
  ['databases', 'rateDatabases', Database],
  ['allocations', 'rateAllocations', Network],
];

export function AdminBillingRatesTab({ billing, saving, onSave }: AdminBillingRatesTabProps) {
  const t = useTranslations('AdminBilling');
  const locale = useLocale();
  const [rates, setRates] = useState<BillingRates>(billing.ratesPerHour);
  const [prevRates, setPrevRates] = useState<BillingRates>(billing.ratesPerHour);

  if (prevRates !== billing.ratesPerHour) {
    setPrevRates(billing.ratesPerHour);
    setRates(billing.ratesPerHour);
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t('rates.title')}</h2>
        <p className="mt-1 text-sm text-fg-dim">{t('rates.subtitle')}</p>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
        {RATE_ITEMS.map(([key, labelKey, Icon]) => (
          <SettingsRow
            key={key}
            icon={<Icon />}
            label={t(`rates.${labelKey}`)}
            description={t(`rates.${labelKey}Desc`)}
            displayValue={`${formatCoins(rates[key], locale)} ${t('perHr')}`}
            onSave={async () => {
              await onSave(rates);
            }}
          >
            <input
              type="number"
              min="0"
              step="0.01"
              value={rates[key]}
              disabled={saving}
              onChange={(e) => setRates((prev) => ({ ...prev, [key]: Math.max(0, Number(e.target.value)) }))}
              className="h-9 w-full max-w-md rounded-lg border border-line bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/60"
            />
          </SettingsRow>
        ))}
      </div>
    </div>
  );
}
