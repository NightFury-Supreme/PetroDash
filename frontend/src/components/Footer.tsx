"use client";

import React, { useMemo } from 'react';
import packageInfo from '../../package.json';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import { useAppConfig } from '@/hooks/useAppConfig';
import { useCurrentYear } from '@/hooks/useCurrentYear';
import { useSystemStatus } from '@/hooks/dashboard/useSystemStatus';
import { isAdSenseConfigured } from '@/components/ads/adUtils';
import { openAdPreferences } from '@/components/ads/adConsent';

export interface FooterProps {
  className?: string;
}

export function Footer({ className }: FooterProps = {}) {
  const { config } = useAppConfig();
  const { data: statusData, loading: statusLoading, error: statusError } = useSystemStatus(60000);
  const currentYear = useCurrentYear();
  const t = useTranslations('Footer');
  const tLegal = useTranslations('Legal');
  const tStatus = useTranslations('Dashboard');
  const tAdConsent = useTranslations('AdConsent');
  const adsEnabled = Boolean(config.ads?.enabled && isAdSenseConfigured(config.ads));

  const sysStatus = useMemo<'loading' | 'online' | 'partial' | 'offline' | 'unavailable'>(() => {
    if (statusLoading) return 'loading';
    if (statusError || !statusData) return 'unavailable';

    const allStatuses = [statusData.panel?.status, ...(statusData.nodes || []).map((n) => n.status)];
    if (allStatuses.some((s) => s === 'Major Outage')) {
      return 'offline';
    }
    if (allStatuses.some((s) => s === 'Partial Outage' || s === 'Degraded')) {
      return 'partial';
    }
    if (allStatuses.every((s) => !s || s === 'No Data')) {
      return 'unavailable';
    }
    if (allStatuses.some((s) => s && s !== 'Operational' && s !== 'No Data')) {
      return 'partial';
    }
    return 'online';
  }, [statusLoading, statusError, statusData]);

  return (
    <footer className={`w-full py-5 sm:py-6 px-4 sm:px-6 ${className ?? 'mt-12'}`}>
      <div className="flex flex-col sm:flex-row items-end sm:items-center justify-between gap-1.5 sm:gap-2 text-xs sm:text-[13px] text-fg-dim">
        <div className="flex flex-wrap items-center justify-end sm:justify-start gap-x-2.5 sm:gap-x-3 gap-y-1 text-end sm:text-start">
          <span className="whitespace-nowrap">© {currentYear} {config.branding.siteName}</span>
          <span className="text-fg-ghost" aria-hidden="true">•</span>
          <nav aria-label={tLegal('legalLinks')} className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3">
            <Link href="/terms" className="inline-flex min-h-[44px] sm:min-h-0 items-center whitespace-nowrap transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded">
              {tLegal('termsShort')}
            </Link>
            <span className="text-fg-ghost" aria-hidden="true">•</span>
            <Link href="/privacy" className="inline-flex min-h-[44px] sm:min-h-0 items-center whitespace-nowrap transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded">
              {tLegal('privacyShort')}
            </Link>
            {adsEnabled && (
              <>
                <span className="text-fg-ghost" aria-hidden="true">•</span>
                <button
                  type="button"
                  onClick={openAdPreferences}
                  className="inline-flex min-h-[44px] sm:min-h-0 items-center whitespace-nowrap transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded cursor-pointer"
                >
                  {tAdConsent('manage')}
                </button>
              </>
            )}
          </nav>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-x-2.5 sm:gap-x-4 gap-y-1 text-end">
          <div className="flex items-center gap-1.5 whitespace-nowrap cursor-default">
            {sysStatus === 'loading' && (
              <>
                <span className="w-2 h-2 rounded-full bg-surface-highest animate-pulse" />
                <div className="h-3 w-28 bg-surface-card rounded animate-pulse" />
              </>
            )}
            {sysStatus === 'online' && (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="hover:text-foreground transition-colors">{tStatus('allNormal')}</span>
              </>
            )}
            {sysStatus === 'partial' && (
              <>
                <span className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse" />
                <span className="hover:text-foreground transition-colors">{tStatus('someIssues')}</span>
              </>
            )}
            {sysStatus === 'offline' && (
              <>
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span className="hover:text-foreground transition-colors">{tStatus('majorOutage')}</span>
              </>
            )}
            {sysStatus === 'unavailable' && (
              <>
                <span className="w-2 h-2 rounded-full bg-fg-dim" aria-hidden="true" />
                <span className="hover:text-foreground transition-colors">{t('statusUnavailable')}</span>
              </>
            )}
          </div>
          <span className="text-fg-ghost" aria-hidden="true">•</span>
          <span className="whitespace-nowrap">
            {t('poweredBy')}{' '}
            <a
              href="https://github.com/NightFury-Supreme/PetroDash"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors font-medium text-fg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded"
            >
              PteroDash v{packageInfo.version}
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
