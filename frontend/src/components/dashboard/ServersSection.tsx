"use client";

import { useState } from "react";
import { ServerInfo } from "./types";
import { Server, Cpu, CircuitBoard, HardDrive, ChevronsUpDown, Edit2, Trash2, ShieldAlert } from 'lucide-react';
import { useRouter } from '@/i18n/routing';
import { DeleteDrawer, RowActionButton, StatusIndicator, SafeImage } from "@/components/ui";
import { useTranslations } from 'next-intl';
import { resolveServerStatusDisplay } from '@/components/server/manage/serverState';

interface ServersSectionProps {
  servers: ServerInfo[];
  onDelete: (serverId: string, serverName: string) => void;
  onEdit?: (serverId: string) => void;
  deleting?: string | null;
}

export function ServersSection({ servers, onDelete, onEdit }: ServersSectionProps) {
  const t = useTranslations('Dashboard');
  const tManage = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const router = useRouter();
  const [deletingServer, setDeletingServer] = useState<ServerInfo | null>(null);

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
        <div className="hidden gap-4 grid-cols-[1.5fr_1fr_1fr_100px_80px_80px_80px_100px] border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/20 xl:grid">
          <span className="flex items-center gap-1 hover:text-foreground/40 cursor-pointer transition-colors">{t('colServerName')} <ChevronsUpDown size={12} className="opacity-70" /></span>
          <span className="flex items-center gap-1 hover:text-foreground/40 cursor-pointer transition-colors">{t('colNode')} <ChevronsUpDown size={12} className="opacity-70" /></span>
          <span className="flex items-center gap-1 hover:text-foreground/40 cursor-pointer transition-colors">{t('colEgg')} <ChevronsUpDown size={12} className="opacity-70" /></span>
          <span className="flex items-center gap-1 hover:text-foreground/40 cursor-pointer transition-colors">{tCommon('status')} <ChevronsUpDown size={12} className="opacity-70" /></span>
          <span className="flex items-center gap-1 hover:text-foreground/40 cursor-pointer transition-colors">{t('cpu')} <ChevronsUpDown size={12} className="opacity-70" /></span>
          <span className="flex items-center gap-1 hover:text-foreground/40 cursor-pointer transition-colors">{t('memory')} <ChevronsUpDown size={12} className="opacity-70" /></span>
          <span className="flex items-center gap-1 hover:text-foreground/40 cursor-pointer transition-colors">{t('disk')} <ChevronsUpDown size={12} className="opacity-70" /></span>
          <span className="text-right">{tCommon('action')}</span>
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          {servers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Server className="mb-3 h-8 w-8 text-foreground/20" strokeWidth={1.5} />
              <p className="text-sm text-foreground/40">{t('noServers')}</p>
            </div>
          ) : (
            servers.map((server) => {
              const isReinstalling = server.status?.toLowerCase() === 'reinstalling';
              const { status: currentStatus, label } = resolveServerStatusDisplay(
                server,
                {
                  suspended: t('statusSuspended'),
                  reinstalling: t('statusReinstalling'),
                  creating: t('statusCreating'),
                  queued: t('statusQueued'),
                  queuedPos: server.queuePosition ? t('statusQueuedPos', { pos: server.queuePosition }) : undefined,
                  unreachable: t('statusUnreachable'),
                  active: tCommon('active'),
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
                  className={`group flex flex-col gap-4 px-5 py-5 transition xl:grid xl:grid-cols-[1.5fr_1fr_1fr_100px_80px_80px_80px_100px] xl:items-center text-sm ${canOpen ? 'cursor-pointer hover:bg-foreground/[0.025] focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-foreground/20' : 'hover:bg-foreground/[0.015]'}`}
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
                    <div className="font-mono text-[10px] text-fg-dim truncate mt-0.5" title={t('dashboardId')}>{server.id}</div>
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
                    {!server.isShared && server.status !== 'queued' && server.status !== 'error' && (
                      <>
                        {server.suspended || server.status?.toLowerCase() === 'suspended' ? (
                          <RowActionButton
                            variant="danger"
                            disabled
                            title={t('cannotEditSuspended')}
                          >
                            <ShieldAlert size={14} />
                          </RowActionButton>
                        ) : isReinstalling ? (
                          <RowActionButton
                            variant="default"
                            disabled
                            title={t('cannotEditReinstalling')}
                          >
                            <Edit2 size={14} />
                          </RowActionButton>
                        ) : server.status?.toLowerCase() === 'creating' ? (
                          <RowActionButton
                            variant="default"
                            disabled
                            title={t('cannotEditCreating')}
                          >
                            <Edit2 size={14} />
                          </RowActionButton>
                        ) : isDownOrUnreachable ? (
                          <RowActionButton
                            variant="default"
                            disabled
                            title={t('cannotEditUnreachable')}
                          >
                            <Edit2 size={14} />
                          </RowActionButton>
                        ) : (
                          <RowActionButton
                            variant="default"
                            onClick={() => onEdit?.(server.id)}
                            title={t('editServer')}
                          >
                            <Edit2 size={14} />
                          </RowActionButton>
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
    </section>
  );
}
