'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  Server,
  Save,
  Cpu,
  HardDrive,
  MemoryStick,
  Database,
  Network,
  RotateCcw,
} from 'lucide-react';
import { Drawer, DeleteDrawer } from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';
import { useAdminServerEdit } from '@/hooks/admin/servers';
import { serverManageRequest } from '@/hooks/server/manage';
import { ResourceField } from './ResourceField';
import { AdminEditServerDrawerSkeleton } from './AdminEditServerDrawerSkeleton';
import { AdminEditServerDrawerFooter } from './AdminEditServerDrawerFooter';
import { AdminEditServerStatusBadge, AdminEditServerMeta } from './AdminEditServerHeaderBadges';
import { AdminServerSuspendedNotice } from './AdminServerSuspendedNotice';
import { AdminServerUnreachableNotice } from './AdminServerUnreachableNotice';
import { AdminServerBillingModeRow } from './AdminServerBillingModeRow';
import type { AdminServer, ResourceFieldDef } from './types';

interface AdminEditServerDrawerProps {
  isOpen?: boolean;
  serverId: string;
  onClose: () => void;
  onUpdate?: () => void;
  onReinstalled?: () => void;
  onSuspend?: (server: AdminServer) => void;
  onUnsuspend?: (server: AdminServer) => void;
  refreshKey?: number;
}

const getResourceFields = (t: (key: string) => string): ResourceFieldDef[] => [
  { key: 'cpuPercent', label: t('cpu'), icon: Cpu, unit: '%' },
  { key: 'memoryMb', label: t('ram'), icon: MemoryStick, unit: 'MB' },
  { key: 'diskMb', label: t('disk'), icon: HardDrive, unit: 'MB' },
  { key: 'backups', label: t('backups'), icon: Save, unit: '' },
  { key: 'databases', label: t('databases'), icon: Database, unit: '' },
  { key: 'allocations', label: t('allocations'), icon: Network, unit: '' },
];

export function AdminEditServerDrawer({
  isOpen = true,
  serverId,
  onClose,
  onUpdate,
  onReinstalled,
  onSuspend,
  onUnsuspend,
  refreshKey,
}: AdminEditServerDrawerProps) {
  const t = useTranslations('admin.servers');
  const tManage = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const { showSuccess, showError } = useToast();

  const {
    server,
    name,
    setName,
    limits,
    loading,
    saving,
    saved,
    failed,
    isDeleting,
    errorMsg,
    setErrorMsg,
    loadServer,
    handleChange,
    handleSave: hookHandleSave,
    handleConfirmDelete: hookHandleConfirmDelete,
  } = useAdminServerEdit(serverId, onUpdate, onClose, { enabled: isOpen });

  const [showDeleteDrawer, setShowDeleteDrawer] = useState(false);
  const [showReinstallDrawer, setShowReinstallDrawer] = useState(false);

  useEffect(() => {
    if (!isOpen || !serverId) return;
    loadServer().catch((err: unknown) => {
      const errKey = err instanceof Error ? err.message : 'ERR_STATS_FETCH_FAILED';
      const message = tErrorBackend.has(errKey) ? tErrorBackend(errKey) : (err instanceof Error ? err.message : tCommon('error'));
      setErrorMsg(message);
      showError(message);
    });
  }, [isOpen, serverId, loadServer, tErrorBackend, tCommon, setErrorMsg, showError]);

  useEffect(() => {
    if (!isOpen || !serverId || !refreshKey) return;
    loadServer(true).catch((err: unknown) => {
      const errKey = err instanceof Error ? err.message : 'ERR_STATS_FETCH_FAILED';
      setErrorMsg(tErrorBackend.has(errKey) ? tErrorBackend(errKey) : (err instanceof Error ? err.message : tCommon('error')));
    });
  }, [isOpen, serverId, refreshKey, loadServer, tErrorBackend, tCommon, setErrorMsg]);

  const handleConfirmDelete = async () => {
    try {
      const serverName = server?.name || '';
      await hookHandleConfirmDelete();
      setShowDeleteDrawer(false);
      showSuccess(t('success.serverDeleted', { name: serverName }));
    } catch (err: unknown) {
      const errKey = err instanceof Error ? err.message : 'ERR_PANEL_DELETION_FAILED';
      const message = tErrorBackend.has(errKey) ? tErrorBackend(errKey) : (err instanceof Error ? err.message : t('errors.failedToDelete'));
      setErrorMsg(message);
      showError(message);
    }
  };

  const handleSave = async () => {
    try {
      await hookHandleSave();
      showSuccess(t('success.serverUpdated'));
    } catch (err: unknown) {
      const errKey = err instanceof Error ? err.message : 'ERR_PANEL_UPDATE_FAILED';
      const message = tErrorBackend.has(errKey) ? tErrorBackend(errKey) : (err instanceof Error ? err.message : t('failedToSave'));
      setErrorMsg(message);
      showError(message);
    }
  };

  const isSuspended = server?.suspended || server?.status?.toLowerCase() === 'suspended';
  const isUnreachable = server?.unreachable || server?.status?.toLowerCase() === 'unreachable';
  const canEdit = !isSuspended && !isUnreachable;

  const headerExtra = server ? (
    <AdminEditServerStatusBadge
      server={server}
      isSuspended={Boolean(isSuspended)}
      isUnreachable={Boolean(isUnreachable)}
    />
  ) : null;

  const subtitle = server ? (
    <AdminEditServerMeta server={server} />
  ) : (
    t('updateConfigSubtitle')
  );

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={loading ? t('editServerTitle') : (server?.name ?? t('editServerTitle'))}
      subtitle={subtitle}
      icon={<Server className="text-fg-secondary" size={22} />}
      headerExtra={headerExtra}
      footer={
        !loading && server ? (
          <AdminEditServerDrawerFooter
            server={server}
            canEdit={canEdit}
            isDeleting={isDeleting}
            isSuspended={Boolean(isSuspended)}
            saving={saving}
            saved={saved}
            failed={failed}
            name={name}
            onClose={onClose}
            onOpenDelete={() => setShowDeleteDrawer(true)}
            onSave={handleSave}
            onSuspend={onSuspend ? () => onSuspend(server) : undefined}
            onUnsuspend={onUnsuspend ? () => onUnsuspend(server) : undefined}
          />
        ) : null
      }
    >
      {loading ? (
        <AdminEditServerDrawerSkeleton />
      ) : errorMsg && !server ? (
        <div className="flex flex-col items-center justify-center py-16 text-center gap-2">
          <p className="text-sm font-medium text-fg-secondary">{errorMsg}</p>
          <button
            type="button"
            onClick={() => {
              loadServer(true).catch((err: unknown) => {
                const errKey = err instanceof Error ? err.message : 'ERR_STATS_FETCH_FAILED';
                const message = tErrorBackend.has(errKey) ? tErrorBackend(errKey) : (err instanceof Error ? err.message : tCommon('error'));
                setErrorMsg(message);
                showError(message);
              });
            }}
            className="text-xs text-[#FF5722] hover:underline mt-2"
          >
            {t('tryAgain')}
          </button>
        </div>
      ) : isSuspended && server ? (
        <AdminServerSuspendedNotice server={server} />
      ) : isUnreachable ? (
        <AdminServerUnreachableNotice />
      ) : server ? (
        <div className="space-y-6">
          <section>
            <h2 className="text-base font-semibold text-foreground">{t('serverDetails')}</h2>
            <p className="mt-0.5 text-sm text-fg-dim">{t('serverDetailsDesc')}</p>

            <label className="mb-2 mt-5 block text-sm font-medium text-fg-secondary">
              {t('serverNameLabel')} <span className="text-[#FF5722]">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('enterServerName')}
              className="h-[42px] w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60"
            />
          </section>

          <section className="mt-8 border-t border-foreground/[0.06] pt-6">
            <div className="flex items-center justify-between mb-0.5">
              <h2 className="text-base font-semibold text-foreground">{t('resourceLimits')}</h2>
            </div>
            <p className="text-sm text-fg-dim">{t('resourceLimitsDesc')}</p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
              {getResourceFields(t).map((field) => (
                <ResourceField
                  key={field.key}
                  field={field}
                  value={limits[field.key]}
                  onChange={handleChange}
                />
              ))}
            </div>
          </section>
          <AdminServerBillingModeRow
            serverId={serverId}
            billing={server.billing}
            disabled={!canEdit}
            onChanged={() => {
              void loadServer(true);
              if (onUpdate) onUpdate();
            }}
          />
          <section className="mt-8 flex flex-col gap-3 border-t border-foreground/[0.06] pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-red-600 dark:text-red-400">{tManage('settings.reinstallTitle')}</h2>
              <p className="mt-1 text-xs text-fg-dim">{tManage('settings.reinstallDesc')}</p>
            </div>
            <button
              type="button"
              disabled={!canEdit || server?.status?.toLowerCase() === 'creating' || server?.status?.toLowerCase() === 'reinstalling'}
              onClick={() => setShowReinstallDrawer(true)}
              className="self-start sm:self-auto inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-red-600 dark:text-red-400 transition-colors hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw size={14} className="shrink-0" />
              {tManage('settings.reinstallBtn')}
            </button>
          </section>
        </div>
      ) : null}

      <DeleteDrawer
        isOpen={showReinstallDrawer}
        onClose={() => setShowReinstallDrawer(false)}
        onConfirm={async () => {
          await serverManageRequest('admin', serverId, '/settings/reinstall', { method: 'POST' });
          showSuccess(tManage('settings.reinstallStarted'));
          if (onReinstalled) {
            onReinstalled();
            return;
          }
          if (onUpdate) onUpdate();
          onClose();
        }}
        entityType={tManage('settings.reinstallTitle')}
        entityName={server?.name || ''}
        warningPoints={[tManage('settings.warnReinstall'), tManage('settings.warnCannotUndo')]}
      />

      <DeleteDrawer
        isOpen={showDeleteDrawer}
        onClose={() => setShowDeleteDrawer(false)}
        onConfirm={handleConfirmDelete}
        entityType={tCommon('server')}
        entityName={server?.name || ''}
        warningPoints={[
          t('deleteWarning1'),
          t('deleteWarning2'),
          t('cannotUndo'),
        ]}
      />
    </Drawer>
  );
}
