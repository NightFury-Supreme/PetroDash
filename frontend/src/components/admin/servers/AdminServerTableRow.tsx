'use client';

import React from 'react';
import { Cpu, CircuitBoard, HardDrive, Globe, Server } from 'lucide-react';
import { Link, useRouter } from '@/i18n/routing';
import { useFormatter, useTranslations } from 'next-intl';
import type { AdminServerTableRowProps } from './types';
import { AdminServerRowActions } from './AdminServerRowActions';
import { StatusIndicator, UserAvatar, SafeImage } from '@/components/ui';
import { RenewalStatusBadge } from '@/components/server/RenewalStatusBadge';
import { resolveServerStatusDisplay } from '@/components/server/manage/serverState';
import { formatCoins } from '@/utils/billing';

export function AdminServerTableRow({
  server,
  onDelete,
  onEdit,
  onSuspend,
  onUnsuspend,
  onRenew,
  deleting,
  hideOwner = false,
  showRenewalCol = false,
  gridCols,
}: AdminServerTableRowProps) {
  const t = useTranslations('admin.servers');
  const tDash = useTranslations('Dashboard');
  const tManage = useTranslations('ServerManage');
  const format = useFormatter();
  const router = useRouter();

  const statusLower = server.status?.toLowerCase();
  const { status: currentStatus, label } = resolveServerStatusDisplay(
    server,
    {
      suspended: t('suspended'),
      reinstalling: t('reinstalling'),
      creating: t('creating'),
      queued: t('queued'),
      unreachable: t('unreachable'),
      failed: t('failed'),
      active: t('active'),
      renewalGrace: tDash('renewal.statusGrace'),
      renewalExpired: tDash('renewal.statusExpired'),
      renewalSuspended: tDash('renewal.statusExpired'),
    },
    tManage
  );

  const suspensionExpiry = server.suspendedUntil
    ? format.dateTime(new Date(server.suspendedUntil), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
    : t('permanentSuspension');
  const suspensionTooltip = (server.suspended || statusLower === 'suspended')
    ? (server.suspensionReason === 'renewal_expired'
        ? tDash('renewal.statusExpired')
        : `${server.suspensionReason || t('noReasonProvided')} (${suspensionExpiry})`)
    : undefined;

  const userAvatar =
    server.userId?.profilePicture ||
    server.userId?.oauthProviders?.discord?.avatar ||
    server.userId?.oauthProviders?.google?.picture;

  const isDownOrUnreachable =
    server.unreachable || statusLower === 'unreachable' || statusLower === 'error';
  const canOpen = !server.unreachable && statusLower !== 'unreachable';
  const openServer = () => {
    if (canOpen) router.push(`/admin/servers/${server.id}`);
  };

  const cols = gridCols || (hideOwner
    ? 'lg:grid-cols-[1.4fr_1fr_1fr_120px_72px_90px_96px_172px]'
    : 'lg:grid-cols-[1.4fr_1.4fr_1fr_1fr_120px_72px_88px_94px_172px]');

  return (
    <div
      role={canOpen ? 'link' : undefined}
      tabIndex={canOpen ? 0 : undefined}
      onClick={canOpen ? openServer : undefined}
      onKeyDown={canOpen ? (e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openServer();
        }
      } : undefined}
      className={`group grid grid-cols-1 gap-4 px-5 py-4 transition-colors duration-150 ${cols} lg:items-center ${canOpen ? 'cursor-pointer hover:bg-foreground/[0.025] focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-foreground/20' : 'hover:bg-foreground/[0.015]'}`}
    >
      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('serverName')}
        </p>
        <span className={`block truncate font-mono text-sm font-medium text-fg-body ${canOpen ? 'transition-colors duration-150 group-hover:text-[#FF5722]' : ''}`}>
          {server.name}
        </span>
        <span className="mt-0.5 flex items-center gap-2 truncate font-mono text-[10px] text-fg-dim" title={t('dashboardId')}>
          <span className="truncate">{server.id}</span>
          {server.billing?.mode === 'hourly' ? (
            <span className="shrink-0 text-fg-muted">{formatCoins(server.billing.hourlyRate)} {tManage('billing.perHr')}</span>
          ) : server.billing ? (
            <span className="shrink-0 text-fg-faint">{t('billingClassicShort')}</span>
          ) : null}
        </span>
      </div>

      {!hideOwner && (
        <div className="min-w-0">
          <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
            {t('owner')}
          </p>
          {server.userId?.id ? (
            <Link
              href={`/admin/users/${server.userId.id}`}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              className="group/link flex w-fit max-w-full items-center gap-2.5"
            >
              <UserAvatar
                src={userAvatar}
                username={server.userId.username}
                email={server.userId.email}
                size="sm"
                rounded="full"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-fg-secondary transition-colors duration-150 group-hover/link:text-[#FF5722]">
                  {server.userId.username}
                </p>
                <p className="truncate text-[10px] text-fg-faint">
                  {server.userId.email}
                </p>
              </div>
            </Link>
          ) : (
            <span className="text-xs text-fg-subtle">—</span>
          )}
        </div>
      )}

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('node')}
        </p>
        <div className="flex items-center gap-2 text-xs text-fg-muted">
          <SafeImage
            src={server.location?.flag}
            alt=""
            className="h-3 w-4 shrink-0 rounded-[2px] object-cover opacity-85"
            fallback={<Globe size={13} strokeWidth={1.5} className="shrink-0 text-fg-faint" />}
          />
          <span className="truncate">{server.location?.name || '—'}</span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('egg')}
        </p>
        <div className="flex items-center gap-2 text-xs text-fg-muted">
          <SafeImage
            src={server.egg?.icon}
            alt=""
            className="h-4 w-4 shrink-0 object-contain opacity-85"
            fallback={<Server size={13} strokeWidth={1.5} className="shrink-0 text-fg-faint" />}
          />
          <span className="truncate">{server.egg?.name || '—'}</span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('status')}
        </p>
        <div title={suspensionTooltip}>
          <StatusIndicator status={currentStatus} label={label} />
        </div>
      </div>

      {showRenewalCol && (
        <div className="min-w-0">
          <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
            {tDash('renewal.column')}
          </p>
          {server.renewal?.enabled ? (
            <RenewalStatusBadge renewal={server.renewal} mode="time" />
          ) : (
            <span className="text-xs text-fg-faint">—</span>
          )}
        </div>
      )}

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('cpu')}
        </p>
        <div className="flex items-center gap-1.5 text-xs font-normal text-fg-secondary tabular-nums">
          <Cpu size={12} strokeWidth={1.5} className="shrink-0 text-fg-faint" />
          <span className="truncate">{server.limits?.cpuPercent ?? 0}%</span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('ram')}
        </p>
        <div className="flex items-center gap-1.5 text-xs font-normal text-fg-secondary tabular-nums">
          <CircuitBoard size={12} strokeWidth={1.5} className="shrink-0 text-fg-faint" />
          <span className="truncate">{format.number(server.limits?.memoryMb ?? 0)} MB</span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('disk')}
        </p>
        <div className="flex items-center gap-1.5 text-xs font-normal text-fg-secondary tabular-nums">
          <HardDrive size={12} strokeWidth={1.5} className="shrink-0 text-fg-faint" />
          <span className="truncate">{format.number(server.limits?.diskMb ?? 0)} MB</span>
        </div>
      </div>

      <AdminServerRowActions
        server={server}
        statusLower={statusLower}
        isDownOrUnreachable={isDownOrUnreachable}
        onEdit={onEdit}
        onDelete={onDelete}
        onSuspend={onSuspend}
        onUnsuspend={onUnsuspend}
        onRenew={onRenew}
        deleting={deleting}
      />
    </div>
  );
}
