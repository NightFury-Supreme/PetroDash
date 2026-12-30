import React from 'react';
import { Info, Mail } from 'lucide-react';
import { SettingsDrawerRow, DiscordIcon, GoogleIcon } from '../Shared';
import { OAuthRedirectField, useOAuthBaseUrl, useOAuthCallbackUrl } from '../OAuthRedirectField';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { SecretInput } from '@/components/ui/SecretInput';
import { TabProps, Settings } from '../types';
import { useTranslations } from 'next-intl';
import { useAdminTabSettings } from '@/hooks/admin/settings';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';

const DEFAULT_AUTH_SETTINGS: Partial<Settings> = {
  auth: {
    emailLogin: true,
    emailVerification: false,
    discord: {
      enabled: false,
      autoJoin: false,
      clientId: '',
      guildId: '',
    },
    google: {
      enabled: false,
      clientId: '',
    },
  },
};

export function AuthTab(props?: Partial<TabProps>) {
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');

  const tabHook = useAdminTabSettings<Partial<Settings>>('auth', DEFAULT_AUTH_SETTINGS);

  const formData: Partial<Settings> = props?.formData || tabHook.formData;
  const updateFormData = props?.updateFormData || tabHook.updateFormData;
  const saveSection = props?.saveSection || tabHook.saveSection;
  const loading = props?.loading ?? (tabHook.loading || tabHook.saving);
  const oauthBase = useOAuthBaseUrl();
  const discordDefaultRedirect = useOAuthCallbackUrl('discord');
  const googleDefaultRedirect = useOAuthCallbackUrl('google');

  if (!props?.formData && tabHook.loading) {
    return <AdminSettingsTabSkeleton rows={3} />;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-lg font-semibold text-foreground">{t('authSettingsTitle')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('authSettingsDesc')}</p>
          </div>
        </div>
        
        <div className="divide-y divide-foreground/[0.06]">
          <SettingsDrawerRow 
            icon={<Mail />} 
            label={t('emailLogin')} 
            description={t('emailLoginDesc')} 
            enabled={formData.auth?.emailLogin ?? true} 
            onToggle={async (enabled) => { await saveSection({ auth: { ...formData.auth, emailLogin: enabled } }, t('emailLoginToggled', { status: enabled ? tCommon('enabled') : tCommon('disabled') })); }} 
            onSave={async () => await saveSection({ auth: formData.auth }, t('emailLoginSettingsUpdated'))}
          >
             <div className="space-y-4">
               <ToggleSwitch
                 label={t('enableEmailVerification')}
                 description={t('enableEmailVerificationDesc')}
                 checked={formData.auth?.emailVerification || false}
                 onChange={(checked) => updateFormData('auth.emailVerification', checked)}
                 disabled={loading}
               />
             </div>
          </SettingsDrawerRow>
  
          <SettingsDrawerRow 
            icon={<DiscordIcon size={18} />} 
            label={t('discordLogin')} 
            description={t('discordLoginDesc')} 
            enabled={formData.auth?.discord?.enabled || false} 
            onToggle={async (enabled) => { await saveSection({ auth: { ...formData.auth, discord: { ...formData.auth?.discord, enabled } } }, t('discordLoginToggled', { status: enabled ? tCommon('enabled') : tCommon('disabled') })); }} 
            onSave={async () => await saveSection({ auth: formData.auth }, t('authSettingsUpdated'))}
          >
             <div className="space-y-5">
               <div>
                 <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('discordClientId')}</label>
                 <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder={t('enterDiscordClientId')} value={formData.auth?.discord?.clientId || ''} onChange={(e) => updateFormData('auth.discord.clientId', e.target.value)} disabled={loading} />
               </div>
               <div>
                 <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('discordClientSecret')}</label>
                 <SecretInput
                   value={formData.auth?.discord?.clientSecret}
                   configured={Boolean(formData.auth?.discord?.clientSecretConfigured)}
                   onChange={(v) => updateFormData('auth.discord.clientSecret', v)}
                   placeholder={t('enterDiscordClientSecret')}
                   disabled={loading}
                 />
               </div>
               <OAuthRedirectField provider="discord" />
               
               <div className="pt-3 border-t border-foreground/[0.06]">
                 <ToggleSwitch
                   label={t('autoJoinDiscord')}
                   description={t('autoJoinDiscordDesc')}
                   checked={formData.auth?.discord?.autoJoin || false}
                   onChange={(checked) => updateFormData('auth.discord.autoJoin', checked)}
                   disabled={loading}
                 />
                 
                 {formData.auth?.discord?.autoJoin && (
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                     <div>
                       <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('discordGuildId')}</label>
                       <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder={t('enterDiscordGuildId')} value={formData.auth?.discord?.guildId || ''} onChange={(e) => updateFormData('auth.discord.guildId', e.target.value)} disabled={loading} />
                     </div>
                     <div>
                       <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('discordBotToken')}</label>
                       <SecretInput
                         value={formData.auth?.discord?.botToken}
                         configured={Boolean(formData.auth?.discord?.botTokenConfigured)}
                         onChange={(v) => updateFormData('auth.discord.botToken', v)}
                         placeholder={t('enterDiscordBotToken')}
                         disabled={loading}
                       />
                     </div>
                   </div>
                 )}
               </div>

               <div className="pt-6 mt-6 border-t border-foreground/[0.06]">
                 <div className="flex items-center gap-2 mb-3">
                   <Info size={18} className="text-foreground" />
                   <h4 className="text-sm font-semibold text-foreground">{t('setupInstructions')}</h4>
                 </div>
                 <ul className="space-y-2 text-xs text-fg-dim">
                   <li>• {t('discordStep1')}{' '}
                     <a href="https://discord.com/developers/applications" target="_blank" rel="noopener noreferrer" className="text-[#FF5722] hover:underline">
                       {t('discordDeveloperPortal')}
                     </a>
                   </li>
                   <li>• {t('discordStep2')}</li>
                   <li>• {t('discordStep4')} <code className="bg-sidebar px-1.5 py-0.5 rounded text-fg-secondary font-mono break-all select-all">{discordDefaultRedirect}</code></li>
                   <li>• {t('discordStep3')}</li>
                   <li>• {t('discordStep5')}</li>
                 </ul>
                 {formData.auth?.discord?.autoJoin && (
                   <ul className="mt-3 space-y-1.5 text-xs text-fg-dim">
                     <li className="font-medium text-fg-secondary">{t('forAutoJoin')}</li>
                     <li>• {t('discordStep6')}</li>
                     <li>• {t('discordStep7')}</li>
                     <li>• {t('discordStep8')}</li>
                     <li>• {t('discordStep9')}</li>
                   </ul>
                 )}
               </div>
             </div>
          </SettingsDrawerRow>
  
          <SettingsDrawerRow 
            icon={<GoogleIcon size={18} />} 
            label={t('googleLogin')} 
            description={t('googleLoginDesc')} 
            enabled={formData.auth?.google?.enabled || false} 
            onToggle={async (enabled) => { await saveSection({ auth: { ...formData.auth, google: { ...formData.auth?.google, enabled } } }, t('googleLoginToggled', { status: enabled ? tCommon('enabled') : tCommon('disabled') })); }} 
            onSave={async () => await saveSection({ auth: formData.auth }, t('authSettingsUpdated'))}
          >
             <div className="space-y-4">
               <div>
                 <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('googleClientId')}</label>
                 <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder={t('enterGoogleClientId')} value={formData.auth?.google?.clientId || ''} onChange={(e) => updateFormData('auth.google.clientId', e.target.value)} disabled={loading} />
               </div>
               <div>
                 <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('googleClientSecret')}</label>
                 <SecretInput
                   value={formData.auth?.google?.clientSecret}
                   configured={Boolean(formData.auth?.google?.clientSecretConfigured)}
                   onChange={(v) => updateFormData('auth.google.clientSecret', v)}
                   placeholder={t('enterGoogleClientSecret')}
                   disabled={loading}
                 />
               </div>
               <OAuthRedirectField provider="google" />
               <div className="pt-6 mt-6 border-t border-foreground/[0.06]">
                 <div className="flex items-center gap-2 mb-3">
                   <Info size={18} className="text-foreground" />
                   <h4 className="text-sm font-semibold text-foreground">{t('setupInstructions')}</h4>
                 </div>
                 <ul className="space-y-2 text-xs text-fg-dim">
                   <li>• {t('googleStep1')}{' '}
                     <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer" className="text-[#FF5722] hover:underline">
                       {t('googleCloudConsole')}
                     </a>
                   </li>
                   <li>• {t('googleStep2')}</li>
                   <li>• {t('googleStep3')}</li>
                   <li>• {t('googleStep4')}</li>
                   <li>• {t('googleStep5')}{oauthBase ? <> <code className="bg-sidebar px-1.5 py-0.5 rounded text-fg-secondary font-mono break-all select-all">{oauthBase}</code></> : null}</li>
                   <li>• {t('googleStep6')} <code className="bg-sidebar px-1.5 py-0.5 rounded text-fg-secondary font-mono break-all select-all">{googleDefaultRedirect}</code></li>
                   <li>• {t('googleStep7')}</li>
                 </ul>
               </div>
             </div>
          </SettingsDrawerRow>
        </div>
      </section>
    </div>
  );
}
