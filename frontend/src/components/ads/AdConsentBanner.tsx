'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import { useAppConfig } from '@/hooks/useAppConfig';
import { useIsClient } from '@/hooks/useIsClient';
import { isAdSenseConfigured } from './adUtils';
import { setAdConsent, subscribeAdPreferencesOpen, useAdConsent } from './adConsent';

export function AdConsentBanner() {
  const t = useTranslations('AdConsent');
  const { config } = useAppConfig();
  const isClient = useIsClient();
  const consent = useAdConsent();
  const [forceOpen, setForceOpen] = useState(false);

  const adsEnabled = Boolean(config.ads?.enabled && isAdSenseConfigured(config.ads));

  useEffect(() => {
    if (!adsEnabled) return;
    return subscribeAdPreferencesOpen(() => setForceOpen(true));
  }, [adsEnabled]);

  if (!isClient || !adsEnabled) return null;
  if (consent !== null && !forceOpen) return null;

  const choose = (choice: 'accepted' | 'declined') => {
    setAdConsent(choice);
    setForceOpen(false);
  };

  return (
    <div
      role="region"
      aria-label={t('title')}
      className="fixed inset-x-0 bottom-0 z-[90] border-t border-line bg-background/95 px-4 py-3.5 backdrop-blur-md sm:px-6"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{t('title')}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-fg-dim">
            {t('description')}{' '}
            <Link
              href="/privacy"
              className="text-fg-secondary underline underline-offset-2 transition-colors hover:text-[#FF5722] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded"
            >
              {t('learnMore')}
            </Link>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => choose('declined')}
            className="inline-flex min-h-[44px] sm:min-h-9 flex-1 sm:flex-none items-center justify-center rounded-lg border border-line bg-surface-3 px-4 text-xs font-semibold text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]"
          >
            {t('decline')}
          </button>
          <button
            type="button"
            onClick={() => choose('accepted')}
            className="inline-flex min-h-[44px] sm:min-h-9 flex-1 sm:flex-none items-center justify-center rounded-lg bg-[#FF5722] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#F4511E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]"
          >
            {t('accept')}
          </button>
        </div>
      </div>
    </div>
  );
}
