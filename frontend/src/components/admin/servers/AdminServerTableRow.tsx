'use client';

import React from 'react';
import { Cpu, CircuitBoard, HardDrive } from 'lucide-react';
import { Link, useRouter } from '@/i18n/routing';
import { useTranslations } from 'next-intl';
import type { AdminServerTableRowProps } from './types';
import { AdminServerRowActions } from './AdminServerRowActions';
import { StatusIndicator, UserAvatar, SafeImage } from '@/components/ui';
import { resolveServerStatusDisplay } from '@/components/server/manage/serverState';
import { formatCoins } from '@/utils/billing';

export function AdminServerTableRow({
  server,
  onDelete,
  onEdit,
  onSuspend,
  onUnsuspend,
  deleting,
  hideOwner = false,
}: AdminServerTableRowProps) {
  const t = useTranslations('admin.servers');
  const tManage = useTranslations('ServerManage');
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
    },
    tManage
  );

  const suspensionExpiry = server.suspendedUntil ? new Date(server.suspendedUntil).toUTCString() : t('permanentSuspension');
  const suspensionTooltip = (server.suspended || statusLower === 'suspended') ? `${server.suspensionReason || t('noReasonProvided')} (${suspensionExpiry})` : undefined;
  const statusBadge = <StatusIndicator status={currentStatus} label={label} />;

  const userAvatar =
    server.userId?.profilePicture ||
    server.userId?.oauthProviders?.discord?.avatar ||
    server.userId?.oauthProviders?.google?.picture;

  const isDownOrUnreachable =
    server.unreachable || statusLower === 'unreachable' || statusLower === 'error';
  const isReinstalling = statusLower === 'reinstalling';
  const canOpen =
    isReinstalling ||
    (statusLower !== 'queued' &&
      statusLower !== 'error' &&
      statusLower !== 'creating' &&
      !isDownOrUnreachable);
  const openServer = () => {
    if (canOpen) router.push(`/admin/servers/${server.id}`);
  };

  const cols = hideOwner
    ? 'lg:grid-cols-[1fr_1fr_1fr_100px_80px_100px_100px_160px]'
    : 'lg:grid-cols-[1fr_1.5fr_1fr_1fr_100px_80px_100px_100px_160px]';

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
      className={`group grid grid-cols-1 gap-4 px-5 py-5 transition ${cols} lg:items-center ${canOpen ? 'cursor-pointer hover:bg-foreground/[0.025] focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-foreground/20' : 'hover:bg-foreground/[0.015]'}`}
    >
      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('serverName')}
        </p>
        <span className={`block truncate font-mono text-sm text-fg-body ${canOpen ? 'group-hover:text-[#FF5722] transition-colors' : ''}`}>
          {server.name}
        </span>
        <span className="flex items-center gap-2 truncate font-mono text-[10px] text-fg-subtle mt-0.5" title={t('dashboardId')}>
          <span className="truncate">{server.id}</span>
          {server.billing?.mode === 'hourly' ? (
            <span className="shrink-0 text-fg-muted">{formatCoins(server.billing.hourlyRate)} coins/hr</span>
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
              className="flex items-center gap-2 group/link w-fit"
            >
              <UserAvatar
                src={userAvatar}
                username={server.userId.username}
                email={server.userId.email}
                size="sm"
                rounded="full"
              />
              <div className="min-w-0">
                <p className="text-xs text-fg-secondary group-hover/link:text-[#FF5722] transition-colors truncate">
                  {server.userId.username}
                </p>
                <p className="text-[10px] text-fg-faint truncate">
                  {server.userId.email}
                </p>
              </div>
            </Link>
          ) : (
            <span className="text-xs text-fg-subtle">-</span>
          )}
        </div>
      )}

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('node')}
        </p>
        <div className="flex items-center gap-2 text-fg-muted text-sm">
          {server.location?.flag && (
            <SafeImage
              src={
                server.location.flag.startsWith('http')
                  ? server.location.flag
                  : `${process.env.NEXT_PUBLIC_API_BASE || ''}${
                      server.location.flag.startsWith('/') ? '' : '/'
                    }${server.location.flag}`
              }
              alt=""
              className="w-5 h-4 object-cover rounded-[2px]"
            />
          )}
          <span className="truncate">{server.location?.name || '-'}</span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('egg')}
        </p>
        <div className="flex items-center gap-2 text-fg-muted text-sm">
          {server.egg?.icon && (
            <SafeImage
              src={
                server.egg.icon.startsWith('http')
                  ? server.egg.icon
                  : `${process.env.NEXT_PUBLIC_API_BASE || ''}${
                      server.egg.icon.startsWith('/') ? '' : '/'
                    }${server.egg.icon}`
              }
              alt=""
              className="w-5 h-5 object-contain"
            />
          )}
          <span className="truncate">{server.egg?.name || '-'}</span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('status')}
        </p>
        <div title={suspensionTooltip}>{statusBadge}</div>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('cpu')}
        </p>
        <div className="flex items-center gap-1.5 font-normal text-fg-body text-sm">
          <Cpu size={14} strokeWidth={1.5} className="text-foreground" />
          <span className="truncate">{server.limits?.cpuPercent ?? 0}%</span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('ram')}
        </p>
        <div className="flex items-center gap-1.5 font-normal text-fg-body text-sm">
          <CircuitBoard size={14} strokeWidth={1.5} className="text-foreground" />
          <span className="truncate">{(server.limits?.memoryMb ?? 0).toLocaleString()} MB</span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-wider text-fg-faint lg:hidden">
          {t('disk')}
        </p>
        <div className="flex items-center gap-1.5 font-normal text-fg-body text-sm">
          <HardDrive size={14} strokeWidth={1.5} className="text-foreground" />
          <span className="truncate">{(server.limits?.diskMb ?? 0).toLocaleString()} MB</span>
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
        deleting={deleting}
      />
    </div>
  );
}
