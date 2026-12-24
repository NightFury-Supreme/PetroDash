'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Gavel } from 'lucide-react';
import { useBannedStatus } from '@/hooks/auth';
import { ErrorState, ErrorHeader } from '@/components/error';
import { BannedActions } from './BannedActions';
import { BannedSkeleton } from './BannedSkeleton';

export function BannedView() {
  const t = useTranslations('Banned');
  const { reason, untilText, username, logout, loading } = useBannedStatus();

  if (loading) {
    return <BannedSkeleton />;
  }

  const displayName = username || t('defaultUser');

  return (
    <ErrorState
      fullScreen={true}
      header={<ErrorHeader />}
      icon={<Gavel strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />}
      title={t('title')}
      description={
        <div className="space-y-2.5" suppressHydrationWarning>
          <p className="text-[14px] sm:text-[15px] font-medium text-foreground" suppressHydrationWarning>
            {t('greeting', { username: displayName })}
          </p>

          <p className="text-fg-dim">{t('subtitle')}</p>

          <p className="text-[12px] sm:text-[13px] leading-relaxed" suppressHydrationWarning>
            <span className="text-fg-subtle">{t('reasonLabel')} </span>
            <span className="text-fg-body">{reason || t('noReasonProvided')}</span>
            <span className="text-fg-ghost mx-2.5 select-none" aria-hidden="true">|</span>
            <span className="text-fg-subtle">{t('statusLabel')} </span>
            <span className={untilText ? 'text-[#FF5722]' : 'text-status-danger'}>
              {untilText ? t('bannedUntil', { date: untilText }) : t('lifetimeBan')}
            </span>
          </p>

          <p className="text-[11px] text-fg-subtle">
            {t('contactSupport')}
          </p>
        </div>
      }
      buttons={<BannedActions onLogout={logout} />}
    />
  );
}

export default BannedView;
