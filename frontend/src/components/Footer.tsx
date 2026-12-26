"use client";

import React, { useMemo } from 'react';
import packageInfo from '../../package.json';
import { useTranslations } from 'next-intl';
import { useAppConfig } from '@/hooks/useAppConfig';
import { useCurrentYear } from '@/hooks/useCurrentYear';
import { useSystemStatus } from '@/hooks/dashboard';

export interface FooterProps {
  className?: string;
}

export function Footer({ className }: FooterProps = {}) {
  const { config } = useAppConfig();
  const { data: statusData, loading: statusLoading, error: statusError } = useSystemStatus(60000);
  const currentYear = useCurrentYear();
  const t = useTranslations('Footer');
  const tStatus = useTranslations('Dashboard');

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
    if (allStatuses.some((s) => s && s !== 'Operational')) {
      return 'partial';
    }
    return 'online';
  }, [statusLoading, statusError, statusData]);

  return (
    <footer className={`w-full py-6 px-4 sm:px-6 ${className ?? 'mt-12'}`}>
      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-[13px] text-fg-faint">
        <div className="flex items-center gap-2">
          <span>© {currentYear} {config.branding.siteName}</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center">
          <div className="flex items-center gap-1.5 cursor-default">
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
                <span className="w-2 h-2 rounded-full bg-fg-ghost" />
                <span className="hover:text-foreground transition-colors">{t('statusUnavailable')}</span>
              </>
            )}
          </div>
          <span className="text-fg-ghost">•</span>
          <span>
            {t('poweredBy')}{' '}
            <a
              href="https://github.com/NightFury-Supreme/PetroDash"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors font-medium text-fg-subtle"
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
