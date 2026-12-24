import React from 'react';
import { SettingsDrawerRow, GoogleIcon } from '../Shared';
import { TabProps, Settings } from '../types';
import { useTranslations } from 'next-intl';
import { invalidateAdSenseSettings } from '@/components/ads';
import { useAdminTabSettings } from '@/hooks/admin/settings';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';

const DEFAULT_ADSENSE_SETTINGS = {
  adsense: {
    enabled: false,
    publisherId: '',
    adSlots: {
      header: '',
      sidebar: '',
      footer: '',
      content: '',
      mobile: '',
    },
    adTypes: {
      display: true,
      text: true,
      link: true,
      inFeed: false,
      inArticle: false,
      matchedContent: false,
    },
  },
} as unknown as Settings;

export function AdSenseTab(props?: Partial<TabProps>) {
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');

  const tabHook = useAdminTabSettings('adsense', DEFAULT_ADSENSE_SETTINGS);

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
            <h3 className="text-lg font-semibold text-foreground">{t('adsenseSettingsTitle')}</h3>
            <p className="mt-2 text-sm text-foreground/35">{t('adsenseSettingsDesc')}</p>
          </div>
        </div>
        
        <div className="divide-y divide-foreground/[0.06]">
          <SettingsDrawerRow 
            icon={<GoogleIcon size={18} />} 
            label={t('googleAdsense')} 
            description={t('adsenseSettingsDesc')} 
            enabled={formData.adsense?.enabled || false} 
            onToggle={async (enabled) => {
              await saveSection({ adsense: { ...formData.adsense, enabled } }, t('adsenseToggled', { status: enabled ? tCommon('enabled') : tCommon('disabled') }));
              invalidateAdSenseSettings();
            }} 
            onSave={async () => {
              await saveSection({ adsense: formData.adsense }, t('adsenseSettingsUpdated'));
              invalidateAdSenseSettings();
            }}
          >
             <div className="space-y-6">
               <div>
                 <label className="mb-2 block text-sm font-medium text-fg-secondary">{t('publisherId')}</label>
                 <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder="ca-pub-1234567890123456" value={formData.adsense?.publisherId || ''} onChange={(e) => updateFormData('adsense.publisherId', e.target.value)} disabled={loading} />
                 <p className="mt-1 text-[11px] text-fg-faint">{t('publisherIdHelp')}</p>
               </div>
               
               <div>
                 <h4 className="mb-3 block text-sm font-medium text-fg-secondary">{t('adSlots')}</h4>
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                   {([
                     ['header', t('headerAdSlot')],
                     ['sidebar', t('sidebarAdSlot')],
                     ['footer', t('footerAdSlot')],
                     ['content', t('contentAdSlot')],
                     ['mobile', t('mobileAdSlot')]
                   ] as const).map(([key, label]) => (
                     <div key={key} className="space-y-1.5">
                       <label className="block text-xs font-medium text-fg-secondary">{label}</label>
                       <input type="text" className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50" placeholder={t('enterAdSlotId', { slot: label })} value={formData.adsense?.adSlots?.[key] || ''} onChange={(e) => updateFormData(`adsense.adSlots.${key}`, e.target.value)} disabled={loading} />
                     </div>
                   ))}
                 </div>
               </div>

               <div className="pt-6 mt-6 border-t border-foreground/[0.06]">
                  <h4 className="mb-4 block text-sm font-medium text-fg-secondary">{t('adTypes')}</h4>
                  <div className="flex flex-col">
                    {([
                      ['display', t('displayAds'), t('displayAdsDesc')],
                      ['text', t('textAds'), t('textAdsDesc')],
                      ['link', t('linkAds'), t('linkAdsDesc')],
                      ['inFeed', t('inFeedAds'), t('inFeedAdsDesc')],
                      ['inArticle', t('inArticleAds'), t('inArticleAdsDesc')],
                      ['matchedContent', t('matchedContent'), t('matchedContentDesc')]
                    ] as const).map(([key, label, desc], index) => (
                      <div key={key} className={`flex items-center justify-between py-4 ${index !== 0 ? 'border-t border-foreground/[0.06]' : ''}`}>
                        <div className="flex flex-col">
                          <span className="text-fg-secondary text-sm font-medium mb-0.5">{label}</span>
                          <span className="text-fg-dim text-xs leading-snug">{desc}</span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input type="checkbox" className="sr-only peer" checked={formData.adsense?.adTypes?.[key] || false} onChange={(e) => updateFormData(`adsense.adTypes.${key}`, e.target.checked)} disabled={loading} />
                          <div className="w-11 h-6 bg-surface-sunken peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-accent after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-accent-fg after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent"></div>
                        </label>
                      </div>
                    ))}
                  </div>
               </div>
             </div>
             
             <div className="pt-6 mt-6 border-t border-foreground/[0.06]">
                <div className="flex items-center gap-2 mb-3">
                  <GoogleIcon size={18} />
                  <h4 className="text-sm font-semibold text-foreground">{t('setupInstructions')}</h4>
                </div>
                <ol className="space-y-2 list-decimal list-inside text-xs text-fg-dim">
                  <li>{t('adsenseStep1')} <a href="https://www.google.com/adsense/" target="_blank" rel="noopener noreferrer" className="text-foreground hover:underline">Google AdSense</a></li>
                  <li>{t('adsenseStep2')}</li>
                  <li>{t('adsenseStep3')}</li>
                  <li>{t('adsenseStep4')}</li>
                  <li>{t('adsenseStep5')}</li>
                  <li>{t('adsenseStep6')}</li>
                  <li>{t('adsenseStep7')}</li>
                  <li><strong>{t('note')}:</strong> {t('adsenseNote')}</li>
                </ol>
             </div>
          </SettingsDrawerRow>
        </div>
      </section>
    </div>
  );
}
