import React from 'react';
import { BellRing, Gift, LifeBuoy, Lock, Mail, Receipt, Repeat, Server, ShieldAlert } from 'lucide-react';
import { SettingsDrawerRow } from '../Shared';
import { SecretInput } from '@/components/ui/SecretInput';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { EmailNotificationsConfig, TabProps, Settings } from '../types';
import { useTranslations } from 'next-intl';
import { useAdminTabSettings } from '@/hooks/admin/settings';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';

const DEFAULT_EMAIL_NOTIFICATIONS: EmailNotificationsConfig = {
  billing: true,
  subscriptions: true,
  servers: true,
  reminders: true,
  adminActions: true,
  security: true,
  tickets: true,
  rewards: true,
};

const NOTIFICATION_GROUPS: Array<{
  key: keyof EmailNotificationsConfig;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  labelKey: string;
  descKey: string;
}> = [
  { key: 'billing', icon: Receipt, labelKey: 'emailNotifBilling', descKey: 'emailNotifBillingDesc' },
  { key: 'subscriptions', icon: Repeat, labelKey: 'emailNotifSubscriptions', descKey: 'emailNotifSubscriptionsDesc' },
  { key: 'servers', icon: Server, labelKey: 'emailNotifServers', descKey: 'emailNotifServersDesc' },
  { key: 'reminders', icon: BellRing, labelKey: 'emailNotifReminders', descKey: 'emailNotifRemindersDesc' },
  { key: 'adminActions', icon: ShieldAlert, labelKey: 'emailNotifAdminActions', descKey: 'emailNotifAdminActionsDesc' },
  { key: 'security', icon: Lock, labelKey: 'emailNotifSecurity', descKey: 'emailNotifSecurityDesc' },
  { key: 'tickets', icon: LifeBuoy, labelKey: 'emailNotifTickets', descKey: 'emailNotifTicketsDesc' },
  { key: 'rewards', icon: Gift, labelKey: 'emailNotifRewards', descKey: 'emailNotifRewardsDesc' },
];

const DEFAULT_EMAIL_SETTINGS: Partial<Settings> = {
  smtp: {
    enabled: false,
    host: '',
    port: 587,
    secure: false,
    user: '',
    fromEmail: '',
  },
  notifications: DEFAULT_EMAIL_NOTIFICATIONS,
};

type EmailFormShape = Partial<Settings> & {
  smtp?: Settings['payments']['smtp'];
  notifications?: Partial<EmailNotificationsConfig>;
};

export function EmailTab(props?: Partial<TabProps>) {
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');

  const tabHook = useAdminTabSettings<Partial<Settings>>('email', DEFAULT_EMAIL_SETTINGS);

  const formData: EmailFormShape = props?.formData || tabHook.formData;
  const smtp = formData.smtp || formData.payments?.smtp || ({} as Settings['payments']['smtp']);
  const notifications: EmailNotificationsConfig = {
    ...DEFAULT_EMAIL_NOTIFICATIONS,
    ...(formData.notifications || {}),
  };
  const updateFormData = props?.updateFormData || tabHook.updateFormData;
  const saveSection = props?.saveSection || tabHook.saveSection;
  const loading = props?.loading ?? (tabHook.loading || tabHook.saving);

  if (!props?.formData && tabHook.loading) {
    return <AdminSettingsTabSkeleton rows={2} />;
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-lg font-semibold text-foreground">{t('emailSettingsTitle')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('emailSettingsDesc')}</p>
          </div>
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          <SettingsDrawerRow
            icon={<Mail />}
            label={t('emailConfiguration')}
            description={t('emailConfigurationDesc')}
            enabled={smtp.enabled ?? false}
            onToggle={async (enabled) => {
              await saveSection(
                { smtp: { ...smtp, enabled } },
                t('emailConfigurationToggled', { status: enabled ? tCommon('enabled') : tCommon('disabled') })
              );
            }}
            onSave={async () => await saveSection({ smtp }, t('smtpSettingsUpdated'))}
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col">
                  <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('smtpHost')}</label>
                  <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder="smtp.example.com" value={smtp.host || ''} onChange={(e) => updateFormData('smtp.host', e.target.value)} disabled={loading} />
                </div>
                <div className="flex flex-col">
                  <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('smtpPort')}</label>
                  <input type="number" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder="587" value={smtp.port || ''} onChange={(e) => updateFormData('smtp.port', parseInt(e.target.value) || '')} disabled={loading} />
                </div>
                <div className="flex flex-col">
                  <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('smtpUsername')}</label>
                  <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder="user@example.com" value={smtp.user || ''} onChange={(e) => updateFormData('smtp.user', e.target.value)} disabled={loading} />
                </div>
                <div className="flex flex-col">
                  <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('smtpPassword')}</label>
                  <SecretInput
                    value={smtp.pass}
                    configured={Boolean(smtp.passConfigured)}
                    onChange={(v) => updateFormData('smtp.pass', v)}
                    placeholder={t('enterSmtpPassword')}
                    disabled={loading}
                  />
                </div>
                <div className="flex flex-col md:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('fromEmailAddress')}</label>
                  <input type="email" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder="noreply@example.com" value={smtp.fromEmail || ''} onChange={(e) => updateFormData('smtp.fromEmail', e.target.value)} disabled={loading} />
                  <p className="mt-2 text-[11px] text-fg-faint">{t('fromEmailAddressDesc')}</p>
                </div>
              </div>

              <div className="pt-2 border-t border-foreground/[0.06]">
                <ToggleSwitch
                  label={t('enableTlsSsl')}
                  description={t('enableTlsSslDesc')}
                  checked={smtp.secure || false}
                  onChange={(checked) => updateFormData('smtp.secure', checked)}
                  disabled={loading}
                />
              </div>
            </div>
          </SettingsDrawerRow>
        </div>
      </section>

      <section>
        <div className="mb-5">
          <h3 className="text-lg font-semibold text-foreground">{t('emailNotificationsTitle')}</h3>
          <p className="mt-1.5 text-sm text-fg-dim">{t('emailNotificationsDesc')}</p>
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          {NOTIFICATION_GROUPS.map(({ key, icon: Icon, labelKey, descKey }) => {
            const label = t(labelKey);
            const checked = notifications[key] !== false;
            return (
              <div key={key} className="flex items-start sm:items-center justify-between gap-3 sm:gap-4 px-4 sm:px-5 py-4 transition hover:bg-foreground/[0.02]">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center text-fg-secondary">
                    <Icon size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-fg-secondary">{label}</p>
                    <p className="mt-0.5 text-xs sm:text-[13px] text-fg-dim">{t(descKey)}</p>
                  </div>
                </div>
                <div className="pt-1 sm:pt-0 shrink-0">
                  <ToggleSwitch
                    hideLabel
                    label={label}
                    checked={checked}
                    disabled={loading}
                    onChange={async (next) => {
                      updateFormData(`notifications.${key}`, next);
                      try {
                        await saveSection(
                          { notifications: { ...notifications, [key]: next } },
                          t('emailNotificationToggled', {
                            group: label,
                            status: next ? tCommon('enabled') : tCommon('disabled'),
                          })
                        );
                      } catch {
                        updateFormData(`notifications.${key}`, checked);
                      }
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
