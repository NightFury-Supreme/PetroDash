'use client';

import React from 'react';
import { Cpu, CircuitBoard, HardDrive, Globe, Server } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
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
  isAdmin = true,
}: AdminServerTableRowProps) {
  const t = useTranslations('admin.servers');
  const tCommon = useTranslations('Common');
  const tDash = useTranslations('Dashboard');
  const tManage = useTranslations('ServerManage');
  const format = useFormatter();
  const locale = useLocale();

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

  const cols = gridCols || (hideOwner
    ? 'lg:grid-cols-[1.4fr_1fr_1fr_120px_72px_90px_96px_172px]'
    : 'lg:grid-cols-[1.4fr_1.4fr_1fr_1fr_120px_72px_88px_94px_172px]');

  return (
    <div
      className={`group relative flex flex-col gap-3 px-4 py-5 sm:px-5 transition-colors duration-150 lg:grid ${cols} lg:gap-4 lg:py-4 lg:items-center ${canOpen ? 'cursor-pointer hover:bg-foreground/[0.025]' : 'hover:bg-foreground/[0.015]'}`}
    >
      <div className="flex items-start justify-between gap-3 lg:block min-w-0">
        <div className="min-w-0">
          {canOpen ? (
            <Link
              href={`/admin/servers/${server.id}`}
              className="block truncate text-[15px] leading-snug font-semibold text-foreground lg:text-sm lg:font-mono lg:font-medium lg:text-fg-body transition-colors duration-150 group-hover:text-[#FF5722] after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-[#FF5722]/70"
            >
              {server.name}
            </Link>
          ) : (
            <span className="block truncate text-[15px] leading-snug font-semibold text-foreground lg:text-sm lg:font-mono lg:font-medium lg:text-fg-body">
              {server.name}
            </span>
          )}
          <span className="hidden lg:flex mt-0.5 items-center gap-2 truncate font-mono text-[10px] text-fg-dim" title={t('dashboardId')}>
            <span className="truncate">{server.id}</span>
            {server.billing?.mode === 'hourly' ? (
              <span className="shrink-0 text-fg-muted">{formatCoins(server.billing.hourlyRate, locale)} {tManage('billing.perHr')}</span>
            ) : server.billing ? (
              <span className="shrink-0 text-fg-faint">{t('billingClassicShort')}</span>
            ) : null}
          </span>
          {server.billing?.mode === 'hourly' && (
            <span className="lg:hidden mt-0.5 block text-[11px] font-medium text-fg-dim tabular-nums">
              {formatCoins(server.billing.hourlyRate, locale)} {tManage('billing.perHr')}
            </span>
          )}
        </div>
        <div className="shrink-0 pt-0.5 lg:hidden" title={suspensionTooltip}>
          <StatusIndicator status={currentStatus} label={label} />
        </div>
      </div>

      {!hideOwner && (
        <div className="relative z-10 min-w-0">
          {server.userId?.id ? (
            <Link
              href={`/admin/users/${server.userId.id}`}
              className="group/link flex w-fit max-w-full items-center gap-2"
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
                <p className="hidden lg:block truncate text-[10px] text-fg-faint">
                  {server.userId.email}
                </p>
              </div>
            </Link>
          ) : (
            <span className="text-xs text-fg-dim">{tCommon('deletedUser')}</span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-dim lg:contents">
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <SafeImage
            src={server.location?.flag}
            alt=""
            className="h-3 w-4 shrink-0 rounded-[2px] object-cover opacity-85"
            fallback={<Globe size={13} strokeWidth={1.5} className="shrink-0 text-fg-faint" />}
          />
          <span className="truncate">{server.location?.name || '—'}</span>
        </div>
        <span className="text-fg-ghost lg:hidden" aria-hidden="true">·</span>
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <SafeImage
            src={server.egg?.icon}
            alt=""
            className="h-4 w-4 shrink-0 object-contain opacity-85"
            fallback={<Server size={13} strokeWidth={1.5} className="shrink-0 text-fg-faint" />}
          />
          <span className="truncate">{server.egg?.name || '—'}</span>
        </div>
        <div className="hidden lg:block min-w-0" title={suspensionTooltip}>
          <StatusIndicator status={currentStatus} label={label} />
        </div>
        {showRenewalCol && (
          <div className={`min-w-0 truncate ${server.renewal?.isExpired ? 'hidden lg:block' : 'basis-full lg:basis-auto'}`}>
            {server.renewal?.enabled ? (
              <RenewalStatusBadge renewal={server.renewal} mode="responsive" responsiveBreakpoint="lg" />
            ) : (
              <span className="text-xs text-fg-faint">—</span>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4 pt-1.5 lg:contents lg:pt-0">
        <div className="min-w-0">
          <p className="text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t('cpu')}</p>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-fg-secondary tabular-nums lg:mt-0 lg:font-normal">
            <Cpu size={12} strokeWidth={1.5} className="hidden lg:inline shrink-0 text-fg-faint" />
            <span className="truncate">{format.number(server.limits?.cpuPercent ?? 0)}%</span>
          </div>
        </div>

        <div className="min-w-0">
          <p className="text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t('ram')}</p>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-fg-secondary tabular-nums lg:mt-0 lg:font-normal">
            <CircuitBoard size={12} strokeWidth={1.5} className="hidden lg:inline shrink-0 text-fg-faint" />
            <span className="truncate">{format.number(server.limits?.memoryMb ?? 0)} MB</span>
          </div>
        </div>

        <div className="min-w-0">
          <p className="text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t('disk')}</p>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-fg-secondary tabular-nums lg:mt-0 lg:font-normal">
            <HardDrive size={12} strokeWidth={1.5} className="hidden lg:inline shrink-0 text-fg-faint" />
            <span className="truncate">{format.number(server.limits?.diskMb ?? 0)} MB</span>
          </div>
        </div>
      </div>

      <div className="relative z-10 min-w-0">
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
          isAdmin={isAdmin}
        />
      </div>
    </div>
  );
}
