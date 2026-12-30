"use client";

import { useMemo, useState } from "react";
import { ServerInfo } from "./types";
import { Server, Cpu, CircuitBoard, HardDrive, Edit2, Trash2, ShieldAlert, RefreshCw, MapPin, Box } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { DeleteDrawer, EmptyState, RowActionButton, StatusIndicator, SafeImage } from "@/components/ui";
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { resolveServerStatusDisplay } from '@/components/server/manage/serverState';
import { RenewServerDrawer } from '@/components/server/RenewServerDrawer';
import { RenewalStatusBadge } from '@/components/server/RenewalStatusBadge';
import { formatCoins } from '@/utils/billing';
import { sortServers, type ServerSortKey, type ServerSortState } from './serverSort';
import { ServersTableHeader } from './ServersTableHeader';

interface ServersSectionProps {
  servers: ServerInfo[];
  onDelete: (serverId: string, serverName: string) => void;
  onEdit?: (serverId: string) => void;
  onRenewed?: () => void;
  userCoins?: number;
  isHourly?: boolean;
  deleting?: string | null;
}

export function ServersSection({ servers, onDelete, onEdit, onRenewed, userCoins, isHourly = false }: ServersSectionProps) {
  const t = useTranslations('Dashboard');
  const tManage = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const locale = useLocale();
  const [deletingServer, setDeletingServer] = useState<ServerInfo | null>(null);
  const [renewingServer, setRenewingServer] = useState<ServerInfo | null>(null);
  const [lastRenewingServer, setLastRenewingServer] = useState<ServerInfo | null>(null);
  const [prevRenewingServer, setPrevRenewingServer] = useState<ServerInfo | null>(null);
  if (prevRenewingServer !== renewingServer) {
    setPrevRenewingServer(renewingServer);
    if (renewingServer) setLastRenewingServer(renewingServer);
  }
  const displayRenewing = renewingServer || lastRenewingServer;
  const [sort, setSort] = useState<ServerSortState | null>(null);
  const showRenewalCol = servers.some((s) => s.renewal?.enabled);
  const gridCols = showRenewalCol
    ? 'xl:grid-cols-[1.5fr_0.9fr_0.9fr_155px_95px_72px_80px_80px_100px]'
    : 'xl:grid-cols-[1.5fr_1fr_1fr_100px_80px_80px_80px_100px]';

  const handleSort = (key: ServerSortKey) => {
    setSort((prev) =>
      prev?.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    );
  };

  const sortedServers = useMemo(
    () =>
      sortServers(servers, sort, {
        unknown: tCommon('unknown'), suspended: t('statusSuspended'), reinstalling: t('statusReinstalling'),
        creating: t('statusCreating'), queued: t('statusQueued'), unreachable: t('statusUnreachable'),
        active: tCommon('active'), renewalGrace: t('renewal.statusGrace'), renewalExpired: t('renewal.statusNeeded'),
        queuedPos: (pos: number) => t('statusQueuedPos', { pos }),
      }, tManage),
    [servers, sort, t, tCommon, tManage]
  );

  const handleConfirmDelete = async () => {
    if (!deletingServer) return;
    await onDelete(deletingServer.id, deletingServer.name);
  };

  return (
    <section>
      <div className="mb-4 flex items-end justify-between pt-5 sm:pt-7 px-4 sm:px-6">
        <div>
          <h2 className="text-base font-semibold text-foreground">{t('servers')}</h2>
          <p className="mt-1 text-xs text-fg-dim">
            {t('serversSubtitle')}
          </p>
        </div>
      </div>

      <div className="w-full">
        <ServersTableHeader
          gridCols={gridCols} showRenewalCol={showRenewalCol} sort={sort} onSort={handleSort}
          labels={{
            name: t('colServerName'), node: t('colNode'), egg: t('colEgg'),
            status: tCommon('status'), renewal: t('renewal.column'), cpu: t('cpu'),
            memory: t('memory'), disk: t('disk'), action: tCommon('action'),
          }}
        />

        <div className="divide-y divide-foreground/[0.06]">
          {sortedServers.length === 0 ? (
            <EmptyState icon={Server} title={t('noServers')} />
          ) : (
            sortedServers.map((server) => {
              const isReinstalling = server.status?.toLowerCase() === 'reinstalling';
              const { status: currentStatus, label } = resolveServerStatusDisplay(
                server,
                {
                  suspended: t('statusSuspended'), reinstalling: t('statusReinstalling'),
                  creating: t('statusCreating'), queued: t('statusQueued'),
                  queuedPos: server.queuePosition ? t('statusQueuedPos', { pos: server.queuePosition }) : undefined,
                  unreachable: t('statusUnreachable'), active: tCommon('active'),
                  renewalGrace: t('renewal.statusGrace'), renewalExpired: t('renewal.statusNeeded'),
                },
                tManage
              );

              const statusBadge = <StatusIndicator status={currentStatus} label={label} />;

              const regionName = server.location || tCommon('unknown');
              const isDownOrUnreachable = server.unreachable || server.status?.toLowerCase() === 'unreachable' || server.status?.toLowerCase() === 'error';
              const canOpen = isReinstalling || (server.status !== 'queued' && server.status !== 'error' && server.status !== 'creating' && !isDownOrUnreachable);

              return (
                <div
                  key={server.id}
                  className={`group relative flex flex-col gap-3 px-4 py-5 sm:px-6 transition xl:grid ${gridCols} xl:gap-4 xl:items-center text-sm ${canOpen ? 'cursor-pointer hover:bg-foreground/[0.025]' : 'hover:bg-foreground/[0.015]'}`}
                >
                  <div className="flex items-start justify-between gap-3 xl:block min-w-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        {canOpen ? (
                          <Link
                            href={`/servers/${server.id}`}
                            className="text-[15px] leading-snug font-semibold xl:text-sm xl:font-mono xl:font-medium text-foreground xl:text-fg-body truncate group-hover:text-[#FF5722] transition-colors after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-[#FF5722]/70"
                          >
                            {server.name}
                          </Link>
                        ) : (
                          <div className="text-[15px] leading-snug font-semibold xl:text-sm xl:font-mono xl:font-medium text-foreground xl:text-fg-body truncate">{server.name}</div>
                        )}
                        {server.isShared && <span className="shrink-0 rounded bg-foreground/[0.06] px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-fg-dim">{tCommon('shared')}</span>}
                      </div>
                      <div className="hidden xl:flex items-center gap-2 font-mono text-[10px] text-fg-dim truncate mt-0.5" title={t('dashboardId')}>
                        <span className="truncate">{server.id}</span>
                        {isHourly && server.billing?.mode === 'hourly' && <span className="shrink-0 text-fg-muted">{formatCoins(server.billing.hourlyRate, locale)} {t('billing.perHr')}</span>}
                      </div>
                      {isHourly && server.billing?.mode === 'hourly' && (
                        <div className="xl:hidden mt-0.5 text-[11px] font-medium text-fg-dim tabular-nums">{formatCoins(server.billing.hourlyRate, locale)} {t('billing.perHr')}</div>
                      )}
                    </div>
                    <div className="shrink-0 pt-0.5 xl:hidden" title={isReinstalling ? t('cannotEditReinstalling') : undefined}>{statusBadge}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-dim xl:contents xl:text-sm">
                    <div className="flex items-center gap-1.5 truncate">
                      {server.locationFlag ? <SafeImage src={server.locationFlag.startsWith('http') ? server.locationFlag : `${process.env.NEXT_PUBLIC_API_BASE || ''}${server.locationFlag.startsWith('/') ? '' : '/'}${server.locationFlag}`} alt="" className="w-4 h-3 object-cover rounded-[2px] opacity-85 shrink-0" fallback={<MapPin size={13} className="shrink-0 text-fg-dim" />} /> : <MapPin size={13} className="shrink-0 text-fg-dim" />}
                      <span className="truncate">{regionName}</span>
                    </div>
                    <span className="text-fg-ghost xl:hidden" aria-hidden="true">·</span>
                    <div className="flex items-center gap-1.5 truncate">
                      {server.eggIcon ? <SafeImage src={server.eggIcon.startsWith('http') ? server.eggIcon : `${process.env.NEXT_PUBLIC_API_BASE || ''}${server.eggIcon.startsWith('/') ? '' : '/'}${server.eggIcon}`} alt="" className="w-4 h-4 object-contain opacity-85 shrink-0" fallback={<Box size={13} className="shrink-0 text-fg-dim" />} /> : <Box size={13} className="shrink-0 text-fg-dim" />}
                      <span className="truncate">{server.eggName || tCommon('unknown')}</span>
                    </div>
                    <div className="hidden xl:block" title={isReinstalling ? t('cannotEditReinstalling') : undefined}>{statusBadge}</div>
                    {showRenewalCol && (
                      <div className={`truncate ${server.renewal?.isExpired ? 'hidden xl:block' : 'basis-full xl:basis-auto'}`}>
                        {server.renewal?.enabled ? (
                          <RenewalStatusBadge renewal={server.renewal} mode="responsive" responsiveBreakpoint="xl" />
                        ) : (
                          <span className="text-xs text-fg-faint">—</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-4 pt-1.5 xl:contents xl:pt-0">
                    <div className="min-w-0">
                      <p className="text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint xl:hidden">{t('cpu')}</p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-fg-secondary font-medium xl:font-normal text-xs tabular-nums xl:mt-0"><Cpu size={12} strokeWidth={1.5} className="hidden xl:inline shrink-0 text-foreground" /><span className="truncate">{format.number(server.cpu)}%</span></div>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint xl:hidden">{t('memory')}</p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-fg-secondary font-medium xl:font-normal text-xs tabular-nums xl:mt-0"><CircuitBoard size={12} strokeWidth={1.5} className="hidden xl:inline shrink-0 text-foreground" /><span className="truncate">{format.number(server.memory)} {t('mb')}</span></div>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint xl:hidden">{t('disk')}</p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-fg-secondary font-medium xl:font-normal text-xs tabular-nums xl:mt-0"><HardDrive size={12} strokeWidth={1.5} className="hidden xl:inline shrink-0 text-foreground" /><span className="truncate">{format.number(server.storage)} {t('mb')}</span></div>
                    </div>
                  </div>

                  {!server.isShared && (
                    <div className="relative z-10 flex items-center justify-end gap-1.5 pt-1 xl:pt-0">
                      {server.renewal?.enabled && !server.renewal.exempt && server.status !== 'queued' && server.status !== 'error' && server.status !== 'creating' && (!server.suspended || server.suspensionReason === 'renewal_expired') && (
                        <RowActionButton variant="default" onClick={() => setRenewingServer(server)} title={t('renewal.button')}>
                          <RefreshCw size={14} />
                        </RowActionButton>
                      )}

                      {server.status !== 'queued' && server.status !== 'error' && (
                        <>
                          {server.suspended || server.status?.toLowerCase() === 'suspended' ? (
                            <RowActionButton variant="danger" disabled title={t('cannotEditSuspended')}><ShieldAlert size={14} /></RowActionButton>
                          ) : isReinstalling ? (
                            <RowActionButton variant="default" disabled title={t('cannotEditReinstalling')}><Edit2 size={14} /></RowActionButton>
                          ) : server.status?.toLowerCase() === 'creating' ? (
                            <RowActionButton variant="default" disabled title={t('cannotEditCreating')}><Edit2 size={14} /></RowActionButton>
                          ) : isDownOrUnreachable ? (
                            <RowActionButton variant="default" disabled title={t('cannotEditUnreachable')}><Edit2 size={14} /></RowActionButton>
                          ) : (
                            <RowActionButton variant="default" onClick={() => onEdit?.(server.id)} title={t('editServer')}><Edit2 size={14} /></RowActionButton>
                          )}
                        </>
                      )}

                      <RowActionButton
                        variant="danger"
                        onClick={() => setDeletingServer(server)}
                        disabled={server.suspended || server.status?.toLowerCase() === 'suspended' || server.status?.toLowerCase() === 'creating' || isReinstalling}
                        title={isReinstalling ? t('cannotDeleteReinstalling') : server.status?.toLowerCase() === 'creating' ? t('cannotDeleteCreating') : (server.suspended || server.status?.toLowerCase() === 'suspended' ? t('cannotDeleteSuspended') : t('deleteServer'))}
                      >
                        <Trash2 size={14} />
                      </RowActionButton>
                    </div>
                  )}
                  {server.isShared && <div className="hidden xl:block" />}
                </div>
              );
            })
          )}
        </div>
      </div>

      <DeleteDrawer
        isOpen={!!deletingServer}
        onClose={() => setDeletingServer(null)}
        onConfirm={handleConfirmDelete}
        entityType={t('deleteDrawerEntity')}
        entityName={deletingServer?.name || ''}
        entitySubText={deletingServer ? `${t('colNode')}: ${deletingServer.location || tCommon('unknown')}` : ''}
        warningPoints={
          deletingServer?.status === 'queued' || deletingServer?.status === 'error'
            ? [
                t('warnQueueRemove'),
                t('warnRecreateManual'),
                t('warnCannotUndo')
              ]
            : [
                t('warnPermDelete'),
                t('warnDataLost'),
                t('warnCannotUndo')
              ]
        }
      />

      {displayRenewing && displayRenewing.renewal && (
        <RenewServerDrawer
          isOpen={Boolean(renewingServer && renewingServer.renewal)}
          serverId={displayRenewing.id}
          serverName={displayRenewing.name}
          renewal={displayRenewing.renewal}
          userCoins={userCoins}
          isSuspendedForRenewal={Boolean(displayRenewing.suspended && displayRenewing.suspensionReason === 'renewal_expired')}
          onClose={() => setRenewingServer(null)}
          onRenewed={() => onRenewed?.()}
        />
      )}
    </section>
  );
}
