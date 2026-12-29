'use client';

import { useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Crown, Clock, AlertTriangle } from 'lucide-react';
import { formatRenewalRemaining, type ServerRenewalInfo } from '@/utils/billing';

interface RenewalStatusBadgeProps {
  renewal?: ServerRenewalInfo;
  mode?: 'badge' | 'time';
  showExact?: boolean;
  className?: string;
}

export function RenewalStatusBadge({
  renewal,
  mode = 'badge',
  showExact = false,
  className = '',
}: RenewalStatusBadgeProps) {
  const t = useTranslations('Dashboard');
  const format = useFormatter();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!renewal?.enabled || renewal.exempt) return;
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [renewal?.enabled, renewal?.exempt]);

  if (!renewal?.enabled) return null;

  if (renewal.exempt) {
    return (
      <span className={`inline-flex items-center gap-1 text-xs text-fg-dim ${className}`}>
        <Crown size={11} className="shrink-0" />
        <span>{t('renewal.statusExempt')}</span>
      </span>
    );
  }

  if (renewal.isExpired && renewal.inGrace) {
    const graceLeft = formatRenewalRemaining(renewal.graceUntil, nowMs);
    const exactGrace = renewal.graceUntil
      ? format.dateTime(new Date(renewal.graceUntil), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      : undefined;
    const text = mode === 'time'
      ? (graceLeft ? t('renewal.graceTimeLeft', { time: graceLeft }) : t('renewal.statusExpired'))
      : `${t('renewal.statusGrace')}${graceLeft ? ` · ${graceLeft}` : ''}`;
    return (
      <span
        suppressHydrationWarning
        title={exactGrace}
        className={`inline-flex items-center gap-1 text-xs font-medium text-status-danger ${className}`}
      >
        <AlertTriangle size={11} className="shrink-0" />
        <span>{text}</span>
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

  const remaining = formatRenewalRemaining(renewal.expiresAt, nowMs);
  if (!remaining) return null;
  const exactExpiry = renewal.expiresAt
    ? format.dateTime(new Date(renewal.expiresAt), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : undefined;
  const label = mode === 'time' ? remaining : t('renewal.statusRemaining', { time: remaining });

  return (
    <span
      suppressHydrationWarning
      title={exactExpiry}
      className={`inline-flex items-center gap-1 text-xs text-fg-dim tabular-nums ${className}`}
    >
      <Clock size={11} className="shrink-0" />
      <span>
        {label}
        {showExact && exactExpiry ? ` (${exactExpiry})` : ''}
      </span>
    </span>
  );
}
