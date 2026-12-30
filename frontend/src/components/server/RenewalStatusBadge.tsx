'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Crown, Clock, AlertTriangle } from 'lucide-react';
import { formatRenewalRemaining, type ServerRenewalInfo } from '@/utils/billing';
import { useSharedClock } from '@/hooks/useSharedClock';

interface RenewalStatusBadgeProps {
  renewal?: ServerRenewalInfo;
  mode?: 'badge' | 'time' | 'responsive';
  responsiveBreakpoint?: 'lg' | 'xl';
  showExact?: boolean;
  className?: string;
}

export function RenewalStatusBadge({
  renewal,
  mode = 'badge',
  responsiveBreakpoint = 'xl',
  showExact = false,
  className = '',
}: RenewalStatusBadgeProps) {
  const t = useTranslations('Dashboard');
  const format = useFormatter();
  const isActive = Boolean(renewal?.enabled && !renewal.exempt);
  const clockMs = useSharedClock(30000, isActive);

  if (!renewal?.enabled) return null;

  if (renewal.exempt) {
    return (
      <span className={`inline-flex items-center gap-1 text-xs text-fg-dim ${className}`}>
        <Crown size={11} className="shrink-0" />
        <span>{t('renewal.statusExempt')}</span>
      </span>
    );
  }

  const mobileHidden = responsiveBreakpoint === 'lg' ? 'hidden lg:inline' : 'hidden xl:inline';
  const desktopHidden = responsiveBreakpoint === 'lg' ? 'lg:hidden' : 'xl:hidden';

  if (renewal.isExpired && renewal.inGrace) {
    const graceLeft = clockMs > 0 ? formatRenewalRemaining(renewal.graceUntil, clockMs) : null;
    const exactGrace = renewal.graceUntil
      ? format.dateTime(new Date(renewal.graceUntil), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      : undefined;
    const badgeText = `${t('renewal.statusGrace')}${graceLeft ? ` · ${graceLeft}` : ''}`;
    const timeText = graceLeft ? t('renewal.graceTimeLeft', { time: graceLeft }) : t('renewal.statusExpired');
    return (
      <span
        suppressHydrationWarning
        title={exactGrace}
        className={`inline-flex items-center gap-1 text-xs font-medium text-status-danger ${className}`}
      >
        <AlertTriangle size={11} className="shrink-0" />
        {mode === 'responsive' ? (
          <>
            <span className={desktopHidden}>{badgeText}</span>
            <span className={mobileHidden}>{timeText}</span>
          </>
        ) : (
          <span>{mode === 'time' ? timeText : badgeText}</span>
        )}
      </span>
    );
  }

  if (renewal.isExpired) {
    return (
      <span className={`inline-flex items-center gap-1 text-xs font-medium text-status-danger ${className}`}>
        <AlertTriangle size={11} className="shrink-0" />
        <span>{t('renewal.statusExpired')}</span>
      </span>
    );
  }

  const remaining = clockMs > 0 ? formatRenewalRemaining(renewal.expiresAt, clockMs) : null;
  if (!remaining) return null;
  const exactExpiry = renewal.expiresAt
    ? format.dateTime(new Date(renewal.expiresAt), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : undefined;
  const badgeText = t('renewal.statusRemaining', { time: remaining });
  const timeText = remaining;

  return (
    <span
      suppressHydrationWarning
      title={exactExpiry}
      className={`inline-flex items-center gap-1 text-xs text-fg-dim tabular-nums ${className}`}
    >
      <Clock size={11} className="shrink-0" />
      {mode === 'responsive' ? (
        <>
          <span className={desktopHidden}>{badgeText}</span>
          <span className={mobileHidden}>{timeText}</span>
        </>
      ) : (
        <span>
          {mode === 'time' ? timeText : badgeText}
          {showExact && exactExpiry ? ` (${exactExpiry})` : ''}
        </span>
      )}
    </span>
  );
}
