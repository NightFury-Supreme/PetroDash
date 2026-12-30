import React from 'react';
import { Server, Cpu, MemoryStick, HardDrive, Archive, Network, Database, Coins } from 'lucide-react';
import { SettingsRow } from '../Shared';
import { TabProps, Settings } from '../types';
import { useFormatter, useTranslations } from 'next-intl';
import { useAdminTabSettings } from '@/hooks/admin/settings';
import { useBillingConfig } from '@/hooks/billing';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';

const DEFAULT_RESOURCES_SETTINGS: Partial<Settings> = {
  defaults: {
    cpuPercent: 80,
    memoryMb: 2048,
    diskMb: 5120,
    serverSlots: 1,
    backups: 0,
    allocations: 1,
    databases: 0,
    coins: 0,
  },
};

export function ResourcesTab(props?: Partial<TabProps>) {
  const t = useTranslations('AdminSettings');
  const format = useFormatter();

  const tabHook = useAdminTabSettings<Partial<Settings>>('resources', DEFAULT_RESOURCES_SETTINGS);
  const { isHourly } = useBillingConfig();

  const formData: Partial<Settings> = props?.formData || tabHook.formData;
  const updateFormData = props?.updateFormData || tabHook.updateFormData;
  const saveSection = props?.saveSection || tabHook.saveSection;
  const loading = props?.loading ?? (tabHook.loading || tabHook.saving);

  if (!props?.formData && tabHook.loading) {
    return <AdminSettingsTabSkeleton rows={8} />;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-lg font-semibold text-foreground">{t('defaultResourcesTitle')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('defaultResourcesDesc')}</p>
            {isHourly && (
              <p className="mt-2 text-xs text-fg-dim">{t('hourlyOnlyCoinsNote')}</p>
            )}
          </div>
        </div>
        
        <div className="divide-y divide-foreground/[0.06]">
          {([
            ['cpuPercent', t('cpuPercent'), t('cpuPercentDesc')],
            ['memoryMb', t('memoryMb'), t('memoryMbDesc')],
            ['diskMb', t('diskMb'), t('diskMbDesc')],
            ['serverSlots', t('serverSlots'), t('serverSlotsDesc')],
            ['backups', t('backups'), t('backupsDesc')],
            ['allocations', t('allocations'), t('allocationsDesc')],
            ['databases', t('databases'), t('databasesDesc')],
            ['coins', t('coins'), t('coinsDesc')]
          ] as [keyof Settings['defaults'], string, string][]).map(([key, label, tooltip]) => (
              <SettingsRow 
                key={key} 
                icon={
                  key === 'cpuPercent' ? <Cpu /> : 
                  key === 'memoryMb' ? <MemoryStick /> : 
                  key === 'diskMb' ? <HardDrive /> : 
                  key === 'serverSlots' ? <Server /> : 
                  key === 'backups' ? <Archive /> : 
                  key === 'allocations' ? <Network /> : 
                  key === 'databases' ? <Database /> : 
                  key === 'coins' ? <Coins /> : 
                  <Server />
                } 
                label={label} 
                description={tooltip} 
                displayValue={format.number(Number(formData.defaults?.[key] ?? 0))}
                disabled={isHourly && key !== 'coins'}
                onSave={() => saveSection({ defaults: formData.defaults }, t('defaultResourcesUpdated'))}
              >
              <input
                type="number"
                min="0"
                className="h-9 w-full max-w-md rounded-lg border bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:ring-1 transition-all disabled:opacity-50 border-[#FF5722]/50 focus:ring-[#FF5722]/50"
                value={formData.defaults?.[key] || 0}
                onChange={(e) => updateFormData(`defaults.${key}`, Number(e.target.value))}
                disabled={loading}
              />
            </SettingsRow>
          ))}
        </div>
      </section>
    </div>
  );
}
