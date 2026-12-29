'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Cpu, MemoryStick, HardDrive, Archive, Database, Network } from 'lucide-react';
import { SettingsRow } from '@/components/admin/settings/Shared';
import type { BillingConfig, BillingLimits } from '@/utils/billing';

interface AdminBillingBoundsTabProps {
  billing: BillingConfig;
  saving: boolean;
  onSave: (limits: BillingLimits) => Promise<boolean>;
}

const BOUND_ITEMS: Array<[keyof BillingLimits, string, typeof Cpu]> = [
  ['minMemoryMb', 'minMemoryMb', MemoryStick],
  ['maxMemoryMb', 'maxMemoryMb', MemoryStick],
  ['minCpuPercent', 'minCpuPercent', Cpu],
  ['maxCpuPercent', 'maxCpuPercent', Cpu],
  ['minDiskMb', 'minDiskMb', HardDrive],
  ['maxDiskMb', 'maxDiskMb', HardDrive],
  ['maxBackups', 'maxBackups', Archive],
  ['maxDatabases', 'maxDatabases', Database],
  ['maxAllocations', 'maxAllocations', Network],
];

export function AdminBillingBoundsTab({ billing, saving, onSave }: AdminBillingBoundsTabProps) {
  const t = useTranslations('AdminBilling');
  const format = useFormatter();
  const [limits, setLimits] = useState<BillingLimits>(billing.limits);
  const [prevLimits, setPrevLimits] = useState<BillingLimits>(billing.limits);

  if (prevLimits !== billing.limits) {
    setPrevLimits(billing.limits);
    setLimits(billing.limits);
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t('bounds.title')}</h2>
        <p className="mt-1 text-sm text-fg-dim">{t('bounds.subtitle')}</p>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
        {BOUND_ITEMS.map(([key, labelKey, Icon]) => (
          <SettingsRow
            key={key}
            icon={<Icon />}
            label={t(`bounds.${labelKey}`)}
            description={t(`bounds.${labelKey}Desc`)}
            displayValue={format.number(limits[key])}
            onSave={async () => { await onSave(limits); }}
          >
            <input
              type="number"
              min="0"
              step="1"
              disabled={saving}
              value={limits[key]}
              onChange={(e) => setLimits((prev) => ({ ...prev, [key]: Math.max(0, Math.floor(Number(e.target.value))) }))}
              className="h-9 w-full max-w-md rounded-lg border border-line bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/60"
            />
          </SettingsRow>
        ))}
      </div>
    </div>
  );
}
