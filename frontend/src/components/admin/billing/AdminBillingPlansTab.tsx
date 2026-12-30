'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Layers, DollarSign, ShieldAlert, Clock, RefreshCw } from 'lucide-react';
import { SettingsRow } from '@/components/admin/settings/Shared';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import type { BillingConfig, BillingPlansConfig } from '@/utils/billing';

interface AdminBillingPlansTabProps {
  billing: BillingConfig;
  saving: boolean;
  onSave: (plans: BillingPlansConfig) => Promise<boolean>;
}

export function AdminBillingPlansTab({ billing, saving, onSave }: AdminBillingPlansTabProps) {
  const t = useTranslations('AdminBilling');
  const [plans, setPlans] = useState<BillingPlansConfig>(billing.plans);
  const [prevPlans, setPrevPlans] = useState<BillingPlansConfig>(billing.plans);

  if (prevPlans !== billing.plans) {
    setPrevPlans(billing.plans);
    setPlans(billing.plans);
  }

  const updateToggle = async (key: 'allowPlanStacking' | 'showPlanPricing' | 'autoSuspendOverQuota' | 'subscriptionsEnabled', value: boolean) => {
    const next = { ...plans, [key]: value };
    setPlans(next);
    await onSave(next);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t('plans.title')}</h2>
        <p className="mt-1 text-sm text-fg-dim">{t('plans.subtitle')}</p>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
        <div className="px-4 sm:px-5 py-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center text-fg-secondary"><Layers size={16} /></div>
            <div className="min-w-0 flex-1">
              <ToggleSwitch
                label={t('plans.allowStacking')}
                description={t('plans.allowStackingDesc')}
                checked={plans.allowPlanStacking}
                disabled={saving}
                onChange={(v) => void updateToggle('allowPlanStacking', v)}
              />
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center text-fg-secondary"><DollarSign size={16} /></div>
            <div className="min-w-0 flex-1">
              <ToggleSwitch
                label={t('plans.showPricing')}
                description={t('plans.showPricingDesc')}
                checked={plans.showPlanPricing}
                disabled={saving}
                onChange={(v) => void updateToggle('showPlanPricing', v)}
              />
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center text-fg-secondary"><ShieldAlert size={16} /></div>
            <div className="min-w-0 flex-1">
              <ToggleSwitch
                label={t('plans.autoSuspend')}
                description={t('plans.autoSuspendDesc')}
                checked={plans.autoSuspendOverQuota}
                disabled={saving}
                onChange={(v) => void updateToggle('autoSuspendOverQuota', v)}
              />
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center text-fg-secondary"><RefreshCw size={16} /></div>
            <div className="min-w-0 flex-1">
              <ToggleSwitch
                label={t('plans.subscriptionsEnabled')}
                description={t('plans.subscriptionsEnabledDesc')}
                checked={Boolean(plans.subscriptionsEnabled)}
                disabled={saving}
                onChange={(v) => void updateToggle('subscriptionsEnabled', v)}
              />
            </div>
          </div>
        </div>

        <SettingsRow
          icon={<Clock />}
          label={t('plans.graceHours')}
          description={t('plans.graceHoursDesc')}
          displayValue={`${plans.gracePeriodHours}h`}
          onSave={async () => { await onSave(plans); }}
        >
          <input
            type="number"
            min="0"
            max="720"
            step="1"
            disabled={saving}
            value={plans.gracePeriodHours}
            onChange={(e) => setPlans((p) => ({ ...p, gracePeriodHours: Math.max(0, Math.floor(Number(e.target.value))) }))}
            className="h-9 w-full max-w-md rounded-lg border border-line bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/60"
          />
        </SettingsRow>
      </div>
    </div>
  );
}
