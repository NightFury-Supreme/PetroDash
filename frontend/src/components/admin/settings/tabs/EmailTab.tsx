import React from 'react';
import { Mail } from 'lucide-react';
import { SettingsDrawerRow } from '../Shared';
import { TabProps, Settings } from '../types';
import { useTranslations } from 'next-intl';
import { useAdminTabSettings } from '@/hooks/admin/settings';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';

const DEFAULT_EMAIL_SETTINGS = {
  payments: {
    smtp: {
      enabled: false,
      host: '',
      port: 587,
      secure: false,
      user: '',
      pass: '',
      fromEmail: '',
    },
  },
} as unknown as Settings;

export function EmailTab(props?: Partial<TabProps>) {
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');

  const tabHook = useAdminTabSettings('email', DEFAULT_EMAIL_SETTINGS);

  const formData = (props?.formData || tabHook.formData) as Settings;
  const updateFormData = props?.updateFormData || tabHook.updateFormData;
  const saveSection = props?.saveSection || tabHook.saveSection;
  const loading = props?.loading ?? (tabHook.loading || tabHook.saving);

  if (!props?.formData && tabHook.loading) {
    return <AdminSettingsTabSkeleton rows={1} />;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-lg font-semibold text-foreground">{t('emailSettingsTitle')}</h3>
            <p className="mt-2 text-sm text-foreground/35">{t('emailSettingsDesc')}</p>
          </div>
        </div>
        
        <div className="divide-y divide-foreground/[0.06]">
          {/* Email Configuration */}
          <SettingsDrawerRow 
            icon={<Mail />} 
            label={t('emailConfiguration')} 
            description={t('emailConfigurationDesc')} 
            enabled={formData.payments?.smtp?.enabled ?? false} 
            onToggle={async (enabled) => { await saveSection({ payments: { smtp: { ...formData.payments?.smtp, enabled } } }, t('emailConfigurationToggled', { status: enabled ? tCommon('enabled') : tCommon('disabled') })); }} 
            onSave={async () => await saveSection({ payments: { smtp: formData.payments?.smtp } }, t('smtpSettingsUpdated'))}
          >
             <div className="space-y-4">
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                   <div className="flex flex-col">
                     <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('smtpHost')}</label>
                     <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder="smtp.example.com" value={formData.payments?.smtp?.host || ''} onChange={(e) => updateFormData('payments.smtp.host', e.target.value)} disabled={loading} />
                   </div>
                   <div className="flex flex-col">
                     <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('smtpPort')}</label>
                     <input type="number" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder="587" value={formData.payments?.smtp?.port || ''} onChange={(e) => updateFormData('payments.smtp.port', parseInt(e.target.value) || '')} disabled={loading} />
                   </div>
                   <div className="flex flex-col">
                     <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('smtpUsername')}</label>
                     <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder="user@example.com" value={formData.payments?.smtp?.user || ''} onChange={(e) => updateFormData('payments.smtp.user', e.target.value)} disabled={loading} />
                   </div>
                   <div className="flex flex-col">
                     <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('smtpPassword')}</label>
                     <input type="password" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder={formData.payments?.smtp?.pass === '***' ? '••••••••••••••••••••••••' : t('enterSmtpPassword')} value={formData.payments?.smtp?.pass === '***' ? '' : (formData.payments?.smtp?.pass || '')} onChange={(e) => updateFormData('payments.smtp.pass', e.target.value)} disabled={loading} />
                     {formData.payments?.smtp?.pass === '***' && (
                       <p className="mt-1.5 text-[11px] text-fg-subtle">{t('secretConfigured')}</p>
                     )}
                   </div>
                   <div className="flex flex-col md:col-span-2">
                     <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('fromEmailAddress')}</label>
                     <input type="email" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder="noreply@example.com" value={formData.payments?.smtp?.fromEmail || ''} onChange={(e) => updateFormData('payments.smtp.fromEmail', e.target.value)} disabled={loading} />
                     <p className="mt-2 text-[11px] text-fg-faint">{t('fromEmailAddressDesc')}</p>
                   </div>
                 </div>
                 
                 <div className="flex items-center justify-between pt-4 border-t border-foreground/[0.06]">
                   <div className="flex flex-col">
                     <span className="text-sm font-medium text-fg-secondary mb-0.5">{t('enableTlsSsl')}</span>
                     <span className="text-xs text-fg-dim">{t('enableTlsSslDesc')}</span>
                   </div>
                   <label className="relative inline-flex items-center cursor-pointer">
                     <input type="checkbox" className="sr-only peer" checked={formData.payments?.smtp?.secure || false} onChange={(e) => updateFormData('payments.smtp.secure', e.target.checked)} disabled={loading} />
                     <div className="w-11 h-6 bg-surface-sunken peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-accent after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-accent-fg after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent"></div>
                   </label>
                 </div>
             </div>
          </SettingsDrawerRow>
        </div>
      </section>
    </div>
  );
}
