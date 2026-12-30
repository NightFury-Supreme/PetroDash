import React from 'react';
import { Gift, Users } from 'lucide-react';
import { SettingsRow } from '../Shared';
import { TabProps, Settings } from '../types';
import { useFormatter, useTranslations } from 'next-intl';
import { useAdminTabSettings } from '@/hooks/admin/settings';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';

const DEFAULT_REFERRALS_SETTINGS: Partial<Settings> = {
  referrals: {
    referrerCoins: 20,
    referredCoins: 10,
    customCodeMinInvites: 10,
  },
};

export function ReferralsTab(props?: Partial<TabProps>) {
  const t = useTranslations('AdminSettings');
  const format = useFormatter();

  const tabHook = useAdminTabSettings<Partial<Settings>>('referrals', DEFAULT_REFERRALS_SETTINGS);

  const formData: Partial<Settings> = props?.formData || tabHook.formData;
  const updateFormData = props?.updateFormData || tabHook.updateFormData;
  const saveSection = props?.saveSection || tabHook.saveSection;
  const loading = props?.loading ?? (tabHook.loading || tabHook.saving);

  if (!props?.formData && tabHook.loading) {
    return <AdminSettingsTabSkeleton rows={3} />;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-lg font-semibold text-foreground">{t('referralSettingsTitle')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('referralSettingsDesc')}</p>
          </div>
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          <SettingsRow icon={<Gift />} label={t('coinsToReferrer')} description={t('coinsToReferrerDesc')} displayValue={format.number(Number(formData.referrals?.referrerCoins ?? 0))} onSave={() => saveSection({ referrals: formData.referrals }, t('referralSettingsUpdated'))}>
            <input
              type="number"
              className="h-9 w-full max-w-md rounded-lg border bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:ring-1 transition-all disabled:opacity-50 border-[#FF5722]/50 focus:ring-[#FF5722]/50"
              placeholder="20"
              value={Number(formData.referrals?.referrerCoins ?? 0)}
              onChange={(e) => updateFormData('referrals.referrerCoins', Number(e.target.value))}
              disabled={loading}
              min={0}
            />
          </SettingsRow>
          <SettingsRow icon={<Gift />} label={t('coinsToReferredUser')} description={t('coinsToReferredUserDesc')} displayValue={format.number(Number(formData.referrals?.referredCoins ?? 0))} onSave={() => saveSection({ referrals: formData.referrals }, t('referralSettingsUpdated'))}>
            <input
              type="number"
              className="h-9 w-full max-w-md rounded-lg border bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:ring-1 transition-all disabled:opacity-50 border-[#FF5722]/50 focus:ring-[#FF5722]/50"
              placeholder="10"
              value={Number(formData.referrals?.referredCoins ?? 0)}
              onChange={(e) => updateFormData('referrals.referredCoins', Number(e.target.value))}
              disabled={loading}
              min={0}
            />
          </SettingsRow>
          <SettingsRow icon={<Users />} label={t('minInvitesForCustomCode')} description={t('minInvitesForCustomCodeDesc')} displayValue={format.number(Number(formData.referrals?.customCodeMinInvites ?? 10))} onSave={() => saveSection({ referrals: formData.referrals }, t('referralSettingsUpdated'))}>
            <input
              type="number"
              className="h-9 w-full max-w-md rounded-lg border bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:ring-1 transition-all disabled:opacity-50 border-[#FF5722]/50 focus:ring-[#FF5722]/50"
              placeholder="10"
              value={Number(formData.referrals?.customCodeMinInvites ?? 10)}
              onChange={(e) => updateFormData('referrals.customCodeMinInvites', Number(e.target.value))}
              disabled={loading}
              min={0}
            />
          </SettingsRow>
        </div>
      </section>
    </div>
  );
}
