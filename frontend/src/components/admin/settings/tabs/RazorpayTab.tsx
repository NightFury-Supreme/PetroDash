import React, { useSyncExternalStore } from 'react';
import { Info } from 'lucide-react';
import { SettingsDrawerRow, RazorpayIcon } from '../Shared';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { SecretInput } from '@/components/ui/SecretInput';
import { TabProps, Settings } from '../types';
import { useTranslations } from 'next-intl';
import { useAdminTabSettings } from '@/hooks/admin/settings';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';

const DEFAULT_RAZORPAY_SETTINGS: Partial<Settings> = {
  razorpay: {
    enabled: false,
    sandbox: false,
    keyId: '',
  },
};

const emptySubscribe = () => () => {};

interface RazorpayShape {
  enabled?: boolean;
  sandbox?: boolean;
  keyId?: string;
  keySecret?: string;
  keySecretConfigured?: boolean;
  webhookSecret?: string;
  webhookSecretConfigured?: boolean;
}

export function RazorpayTab(props?: Partial<TabProps> & { embedded?: boolean }) {
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');
  const origin = useSyncExternalStore(emptySubscribe, () => window.location.origin, () => '');

  const tabHook = useAdminTabSettings<Partial<Settings>>('razorpay', DEFAULT_RAZORPAY_SETTINGS);

  const formData: Partial<Settings> & { razorpay?: RazorpayShape } = props?.formData || tabHook.formData;
  const razorpay: RazorpayShape = formData.razorpay || formData.payments?.razorpay || {};
  const updateFormData = props?.updateFormData || tabHook.updateFormData;
  const saveSection = props?.saveSection || tabHook.saveSection;
  const loading = props?.loading ?? (tabHook.loading || tabHook.saving);

  if (!props?.formData && tabHook.loading) {
    return <AdminSettingsTabSkeleton rows={1} />;
  }

  const webhookBase = (process.env.NEXT_PUBLIC_API_BASE || origin).replace(/\/+$/, '');

  const currentRazorpay = () => ({
    enabled: Boolean(razorpay.enabled),
    sandbox: Boolean(razorpay.sandbox),
    keyId: razorpay.keyId || '',
    ...(razorpay.keySecret !== undefined ? { keySecret: razorpay.keySecret } : {}),
    ...(razorpay.webhookSecret !== undefined ? { webhookSecret: razorpay.webhookSecret } : {}),
  });

  const row = (
    <SettingsDrawerRow
            icon={<RazorpayIcon size={18} />}
            label={t('razorpayPayments')}
            description={t('razorpayPaymentsDesc')}
            enabled={Boolean(razorpay.enabled)}
            onToggle={async (enabled) => { await saveSection({ razorpay: { ...currentRazorpay(), enabled } }, t('razorpayPaymentsToggled', { status: enabled ? tCommon('enabled') : tCommon('disabled') })); }}
            onSave={async () => await saveSection({ razorpay: currentRazorpay() }, t('razorpaySettingsUpdated'))}
          >
             <div className="space-y-4">
               <ToggleSwitch
                 label={t('razorpaySandbox')}
                 description={t('razorpaySandboxDesc')}
                 checked={Boolean(razorpay.sandbox)}
                 onChange={(checked) => updateFormData('razorpay.sandbox', checked)}
                 disabled={loading}
               />
               <div>
                 <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('keyId')}</label>
                 <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder={t('enterRazorpayKeyId')} value={razorpay.keyId || ''} onChange={(e) => updateFormData('razorpay.keyId', e.target.value)} disabled={loading} />
               </div>
               <div>
                 <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('keySecret')}</label>
                 <SecretInput
                   value={razorpay.keySecret}
                   configured={Boolean(razorpay.keySecretConfigured)}
                   onChange={(v) => updateFormData('razorpay.keySecret', v)}
                   placeholder={t('enterRazorpayKeySecret')}
                   disabled={loading}
                 />
               </div>
               <div>
                 <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('webhookSecret')}</label>
                 <SecretInput
                   value={razorpay.webhookSecret}
                   configured={Boolean(razorpay.webhookSecretConfigured)}
                   onChange={(v) => updateFormData('razorpay.webhookSecret', v)}
                   placeholder={t('enterRazorpayWebhookSecret')}
                   disabled={loading}
                 />
                 <p className="mt-2 text-[11px] text-fg-faint">{t('configureRazorpayWebhook')} <code className="break-all bg-surface px-1.5 py-0.5 rounded text-fg-secondary">{webhookBase}/api/razorpay/webhook</code></p>
               </div>
             </div>

             <div className="pt-6 mt-6 border-t border-foreground/[0.06]">
                <div className="flex items-center gap-2 mb-3">
                  <Info size={18} className="text-foreground" />
                  <h4 className="text-sm font-semibold text-foreground">{t('importantNotes')}</h4>
                </div>
                <ul className="space-y-2 text-xs text-fg-dim">
                  <li>• {t('razorpayNote1')}</li>
                  <li>• {t('razorpayNote2')}</li>
                  <li>• {t('razorpayNote3')}</li>
                </ul>
             </div>
          </SettingsDrawerRow>
  );

  if (props?.embedded) return row;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-lg font-semibold text-foreground">{t('razorpaySettingsTitle')}</h3>
            <p className="mt-2 text-sm text-foreground/35">{t('razorpaySettingsDesc')}</p>
          </div>
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          {row}
        </div>
      </section>
    </div>
  );
}
