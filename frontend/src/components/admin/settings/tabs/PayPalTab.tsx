import React, { useSyncExternalStore } from 'react';
import { Info } from 'lucide-react';
import { SettingsDrawerRow, PayPalIcon } from '../Shared';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { TabProps, Settings } from '../types';
import { useTranslations } from 'next-intl';
import { useAdminTabSettings } from '@/hooks/admin/settings';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';

const DEFAULT_PAYPAL_SETTINGS = {
  payments: {
    paypal: {
      enabled: false,
      sandbox: false,
      clientId: '',
      clientSecret: '',
      webhookId: '',
    },
  },
} as unknown as Settings;

const emptySubscribe = () => () => {};

export function PayPalTab(props?: Partial<TabProps>) {
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');
  const origin = useSyncExternalStore(emptySubscribe, () => window.location.origin, () => '');

  const tabHook = useAdminTabSettings('paypal', DEFAULT_PAYPAL_SETTINGS);

  const formData = (props?.formData || tabHook.formData) as Settings;
  const updateFormData = props?.updateFormData || tabHook.updateFormData;
  const saveSection = props?.saveSection || tabHook.saveSection;
  const loading = props?.loading ?? (tabHook.loading || tabHook.saving);

  if (!props?.formData && tabHook.loading) {
    return <AdminSettingsTabSkeleton rows={1} />;
  }

  const webhookBase = process.env.NEXT_PUBLIC_API_BASE || origin;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-lg font-semibold text-foreground">{t('paypalSettingsTitle')}</h3>
            <p className="mt-2 text-sm text-foreground/35">{t('paypalSettingsDesc')}</p>
          </div>
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          <SettingsDrawerRow
            icon={<PayPalIcon size={18} />}
            label={t('paypalPayments')}
            description={t('paypalPaymentsDesc')}
            enabled={formData.payments?.paypal?.enabled || false}
            onToggle={async (enabled) => { await saveSection({ payments: { ...formData.payments, paypal: { ...formData.payments?.paypal, enabled } } }, t('paypalPaymentsToggled', { status: enabled ? tCommon('enabled') : tCommon('disabled') })); }}
            onSave={async () => await saveSection({ payments: { ...formData.payments, paypal: formData.payments?.paypal } }, t('paypalSettingsUpdated'))}
          >
             <div className="space-y-4">
               <ToggleSwitch
                 label={t('paypalSandbox')}
                 description={t('paypalSandboxDesc')}
                 checked={Boolean(formData.payments?.paypal?.sandbox)}
                 onChange={(checked) => updateFormData('payments.paypal.sandbox', checked)}
                 disabled={loading}
               />
               <div>
                 <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('clientId')}</label>
                 <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder={t('enterPaypalClientId')} value={formData.payments?.paypal?.clientId || ''} onChange={(e) => updateFormData('payments.paypal.clientId', e.target.value)} disabled={loading} />
               </div>
               <div>
                 <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('clientSecret')}</label>
                 <input type="password" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50"
                 placeholder={formData.payments?.paypal?.clientSecret === '***' ? '••••••••••••••••••••••••' : t('enterPaypalClientSecret')}
                 value={formData.payments?.paypal?.clientSecret === '***' ? '' : (formData.payments?.paypal?.clientSecret || '')}
                 onChange={(e) => updateFormData('payments.paypal.clientSecret', e.target.value)} disabled={loading} />
                 {formData.payments?.paypal?.clientSecret === '***' && (
                   <p className="mt-1.5 text-[11px] text-fg-subtle">{t('secretConfigured')}</p>
                 )}
               </div>
               <div>
                 <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('webhookId')}</label>
                 <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder={t('enterPaypalWebhookId')} value={formData.payments?.paypal?.webhookId || ''} onChange={(e) => updateFormData('payments.paypal.webhookId', e.target.value)} disabled={loading} />
                 <p className="mt-2 text-[11px] text-fg-faint">{t('configurePaypalWebhook')} <code className="bg-surface px-1.5 py-0.5 rounded text-fg-secondary">{webhookBase}/api/paypal/webhook</code></p>
               </div>
             </div>

             <div className="pt-6 mt-6 border-t border-foreground/[0.06]">
                <div className="flex items-center gap-2 mb-3">
                  <Info size={18} className="text-foreground" />
                  <h4 className="text-sm font-semibold text-foreground">{t('importantNotes')}</h4>
                </div>
                <ul className="space-y-2 text-xs text-fg-dim">
                  <li>• {t('paypalNote1')}</li>
                  <li>• {t('paypalNote2')} <code className="bg-sidebar px-1.5 py-0.5 rounded text-fg-secondary">/plan/success</code> {t('and')} <code className="bg-sidebar px-1.5 py-0.5 rounded text-fg-secondary">/plan/cancel</code></li>
                  <li>• {t('paypalNote3')}</li>
                </ul>
             </div>
          </SettingsDrawerRow>
        </div>
      </section>
    </div>
  );
}
