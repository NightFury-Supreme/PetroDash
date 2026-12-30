'use client';

import React from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { ShieldAlert } from 'lucide-react';
import type { AdminServer } from './types';

interface AdminServerSuspendedNoticeProps {
  server: AdminServer;
}

export function AdminServerSuspendedNotice({ server }: AdminServerSuspendedNoticeProps) {
  const t = useTranslations('admin.servers');
  const tDash = useTranslations('Dashboard');
  const format = useFormatter();

  const reasonLabel =
    server.suspensionReason === 'renewal_expired'
      ? tDash('renewal.statusExpired')
      : server.suspensionReason || t('noReasonProvided');

  const expiryLabel = server.suspendedUntil
    ? format.dateTime(new Date(server.suspendedUntil), {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'UTC',
      })
    : t('permanentSuspension');

  return (
    <div className="space-y-6">
      <div className="border-s-2 border-red-500 ps-4 py-1">
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
          <ShieldAlert size={15} className="shrink-0" />
          <p className="text-sm font-semibold">{t('serverSuspended')}</p>
        </div>
        <p className="mt-1.5 text-xs text-fg-dim leading-relaxed">
          {t('serverSuspendedDesc')}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-y border-foreground/[0.06]">
        <div className="min-w-0">
          <span className="block text-[10px] font-medium uppercase tracking-widest text-fg-faint">
            {t('currentReason')}
          </span>
          <p className="mt-1 text-sm font-medium text-fg-body break-words">
            {reasonLabel}
          </p>
        </div>

        <div className="min-w-0">
          <span className="block text-[10px] font-medium uppercase tracking-widest text-fg-faint">
            {t('currentExpiry')}
          </span>
          <p className="mt-1 text-sm font-medium text-fg-body tabular-nums">
            {expiryLabel}
          </p>
        </div>
      </div>
    </div>
  );
}
