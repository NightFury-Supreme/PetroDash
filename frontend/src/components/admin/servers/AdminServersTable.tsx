'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Server } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { AdminServerTableRow } from './AdminServerTableRow';
import type { AdminServersTableProps } from './types';

export default function AdminServersTable({
  servers,
  onDelete,
  onEdit,
  onSuspend,
  onUnsuspend,
  onRenew,
  deleting,
  hideOwner = false,
  isAdmin = true,
}: AdminServersTableProps) {
  const t = useTranslations('admin.servers');
  const tDash = useTranslations('Dashboard');
  const showRenewalCol = servers.some((s) => s.renewal?.enabled);

  const cols = hideOwner
    ? (showRenewalCol
        ? 'lg:grid-cols-[1.4fr_0.9fr_0.9fr_120px_110px_72px_90px_96px_172px]'
        : 'lg:grid-cols-[1.4fr_1fr_1fr_120px_72px_90px_96px_172px]')
    : (showRenewalCol
        ? 'lg:grid-cols-[1.35fr_1.3fr_0.9fr_0.9fr_120px_110px_72px_88px_94px_172px]'
        : 'lg:grid-cols-[1.4fr_1.4fr_1fr_1fr_120px_72px_88px_94px_172px]');

  return (
    <div className="w-full">
      <div className={`hidden gap-4 lg:grid ${cols} border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[10px] font-medium uppercase tracking-[0.12em] text-fg-faint`}>
        <span>{t('serverName')}</span>
        {!hideOwner && <span>{t('owner')}</span>}
        <span>{t('node')}</span>
        <span>{t('egg')}</span>
        <span>{t('status')}</span>
        {showRenewalCol && <span>{tDash('renewal.column')}</span>}
        <span>{t('cpu')}</span>
        <span>{t('ram')}</span>
        <span>{t('disk')}</span>
        <span className="text-end">{t('actions')}</span>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
        {servers.length === 0 ? (
          <EmptyState icon={Server} title={t('noServers')} />
        ) : (
          servers.map((server) => (
            <AdminServerTableRow
              key={server.id}
              server={server}
              onDelete={onDelete}
              onEdit={onEdit}
              onSuspend={onSuspend}
              onUnsuspend={onUnsuspend}
              onRenew={onRenew}
              deleting={deleting}
              hideOwner={hideOwner}
              showRenewalCol={showRenewalCol}
              gridCols={cols}
              isAdmin={isAdmin}
            />
          ))
        )}
      </div>
    </div>
  );
}

export { AdminServersTable };
