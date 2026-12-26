"use client";

import { useMemo, useState } from "react";
import { ServerInfo } from "./types";
import { Server, Cpu, CircuitBoard, HardDrive, Edit2, Trash2, ShieldAlert, RefreshCw } from 'lucide-react';
import { useRouter } from '@/i18n/routing';
import { DeleteDrawer, EmptyState, RowActionButton, StatusIndicator, SafeImage } from "@/components/ui";
import { useTranslations } from 'next-intl';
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
  const router = useRouter();
  const [deletingServer, setDeletingServer] = useState<ServerInfo | null>(null);
  const [renewingServer, setRenewingServer] = useState<ServerInfo | null>(null);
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
      <div className="mb-5 flex items-end justify-between pt-7 px-5">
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
              const openServer = () => {
                if (canOpen) router.push(`/servers/${server.id}`);
              };

              return (
                <div
                  key={server.id}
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
                  className={`group flex flex-col gap-4 px-5 py-5 transition xl:grid ${gridCols} xl:items-center text-sm ${canOpen ? 'cursor-pointer hover:bg-foreground/[0.025] focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-foreground/20' : 'hover:bg-foreground/[0.015]'}`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={`font-mono text-fg-body truncate font-medium ${canOpen ? 'group-hover:text-[#FF5722] transition-colors' : ''}`}>
                        {server.name}
                      </div>
                      {server.isShared && (
                        <span className="shrink-0 rounded bg-foreground/[0.06] px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-fg-dim">
                          {tCommon('shared')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[10px] text-fg-dim truncate mt-0.5" title={t('dashboardId')}>
                      <span className="truncate">{server.id}</span>
                      {isHourly && server.billing?.mode === 'hourly' && (
                        <span className="shrink-0 text-fg-muted">{formatCoins(server.billing.hourlyRate)} {t('billing.perHr')}</span>
                      )}
                    </div>
                  </div>

                  <div className="text-fg-muted flex items-center gap-2 truncate">
                    {server.locationFlag && (
                      <SafeImage
                        src={server.locationFlag.startsWith('http')
                          ? server.locationFlag
                          : `${process.env.NEXT_PUBLIC_API_BASE || ''}${server.locationFlag.startsWith('/') ? '' : '/'}${server.locationFlag}`}
                        alt=""
                        className="w-4 h-3 object-cover rounded-sm opacity-80"
                      />
                    )}
                    {regionName}
                  </div>

                  <div className="text-fg-muted flex items-center gap-2 truncate">
                    {server.eggIcon && (
                      <SafeImage
                        src={server.eggIcon.startsWith('http')
                          ? server.eggIcon
                          : `${process.env.NEXT_PUBLIC_API_BASE || ''}${server.eggIcon.startsWith('/') ? '' : '/'}${server.eggIcon}`}
                        alt=""
                        className="w-4 h-4 object-contain opacity-80"
                      />
                    )}
                    {server.eggName || tCommon('unknown')}
                  </div>

                  <div title={isReinstalling ? t('cannotEditReinstalling') : undefined}>{statusBadge}</div>

                  {showRenewalCol && (
                    <div className="truncate">
                      {server.renewal?.enabled ? (
                        <RenewalStatusBadge renewal={server.renewal} mode="time" />
                      ) : (
                        <span className="text-xs text-fg-faint">—</span>
                      )}
                    </div>
                  )}

                  <div className="text-fg-secondary">
                    <div className="flex items-center gap-1.5 font-normal text-xs">
                      <Cpu size={12} strokeWidth={1.5} className="text-foreground" />
                      {server.cpu}%
                    </div>
                  </div>

                  <div className="text-fg-secondary">
                    <div className="flex items-center gap-1.5 font-normal text-xs">
                      <CircuitBoard size={12} strokeWidth={1.5} className="text-foreground" />
                      {server.memory} {t('mb')}
                    </div>
                  </div>

                  <div className="text-fg-secondary">
                    <div className="flex items-center gap-1.5 font-normal text-xs">
                      <HardDrive size={12} strokeWidth={1.5} className="text-foreground" />
                      {server.storage} {t('mb')}
                    </div>
                  </div>

                  <div
                    className="flex justify-end gap-2 mt-2 xl:mt-0"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    {!server.isShared && server.renewal?.enabled && !server.renewal.exempt && server.status !== 'queued' && server.status !== 'error' && server.status !== 'creating' && (!server.suspended || server.suspensionReason === 'renewal_expired') && (
                      <RowActionButton
                        variant="default"
                        onClick={() => setRenewingServer(server)}
                        title={t('renewal.button')}
                      >
                        <RefreshCw size={14} />
                      </RowActionButton>
                    )}

                    {!server.isShared && server.status !== 'queued' && server.status !== 'error' && (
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

                    {!server.isShared && (
                      <RowActionButton
                        variant="danger"
                        onClick={() => setDeletingServer(server)}
                        disabled={server.suspended || server.status?.toLowerCase() === 'suspended' || server.status?.toLowerCase() === 'creating' || isReinstalling}
                        title={isReinstalling ? t('cannotDeleteReinstalling') : server.status?.toLowerCase() === 'creating' ? t('cannotDeleteCreating') : (server.suspended || server.status?.toLowerCase() === 'suspended' ? t('cannotDeleteSuspended') : t('deleteServer'))}
                      >
                        <Trash2 size={14} />
                      </RowActionButton>
                    )}
                  </div>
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

      {renewingServer && renewingServer.renewal && (
        <RenewServerDrawer
          isOpen
          serverId={renewingServer.id}
          serverName={renewingServer.name}
          renewal={renewingServer.renewal}
          userCoins={userCoins}
          isSuspendedForRenewal={Boolean(renewingServer.suspended && renewingServer.suspensionReason === 'renewal_expired')}
          onClose={() => setRenewingServer(null)}
          onRenewed={() => onRenewed?.()}
        />
      )}
    </section>
  );
}
