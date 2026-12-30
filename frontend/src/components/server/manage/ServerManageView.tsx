'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/routing';
import { AlertTriangle } from 'lucide-react';
import { ServerManageSkeleton } from '@/components/skeletons/server/manage';
import { useToast } from '@/components/ui/ToastProvider';
import { useServerDelete } from '@/hooks/server';
import { ServerManageError, serverManageRequest, useServerConsole } from '@/hooks/server/manage';
import type { PowerSignal, ServerClientDetails, ServerManageMode, ServerStatusDetails } from '@/hooks/server/manage';
import { ServerManageBanner } from './ServerManageBanner';
import { ServerPowerBar } from './ServerPowerBar';
import { ServerManageTabNav, ServerManageTabKey } from './ServerManageTabNav';
import { ServerManageModuleKey } from './ServerModuleDrawer';
import { ServerConsoleTab } from './ServerConsoleTab';
import { ServerFilesTab } from './ServerFilesTab';
import { ServerActivityTab } from './ServerActivityTab';
import { ServerStatusState } from './ServerStatusState';
import { ServerNoticeBar } from './ServerNoticeBar';
import { ServerManageDrawers, SuspendedRenewDrawer } from './ServerManageDrawers';
import { hasServerPermission, isServerOwnerOrAdmin } from './subuserPermissions';

const NON_READY_CODES = new Set(['ERR_SERVER_REINSTALLING', 'ERR_SERVER_CREATING', 'ERR_SERVER_QUEUED', 'ERR_SERVER_ERROR', 'ERR_SERVER_SUSPENDED_ACTION']);
const POLLING_CODES = new Set(['ERR_SERVER_REINSTALLING', 'ERR_SERVER_CREATING', 'ERR_SERVER_QUEUED']);

interface ServerManageViewProps {
  mode: ServerManageMode;
  serverId: string;
}

export function ServerManageView({ mode, serverId }: ServerManageViewProps) {
  const t = useTranslations('ServerManage');
  const tDashboard = useTranslations('Dashboard');
  const tAdminServers = useTranslations('admin.servers');
  const router = useRouter();
  const pathname = usePathname();
  const { showError, showSuccess } = useToast();
  const { deleteServer } = useServerDelete();

  const [details, setDetails] = useState<ServerClientDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<ServerStatusDetails | null>(null);
  const [activeModule, setActiveModule] = useState<ServerManageModuleKey | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const [unsuspending, setUnsuspending] = useState(false);

  const normalizedPath = pathname.replace(/\/+$/, '');
  const activeTab: ServerManageTabKey =
    normalizedPath.endsWith('/files') || normalizedPath.endsWith('/file') ? 'files'
    : normalizedPath.endsWith('/logs') ? 'logs' : 'console';
  const basePath = mode === 'admin' ? `/admin/servers/${encodeURIComponent(serverId)}` : `/servers/${encodeURIComponent(serverId)}`;

  const targetKey = `${mode}:${serverId}`;
  const [prevKey, setPrevKey] = useState(targetKey);
  if (prevKey !== targetKey) {
    setPrevKey(targetKey);
    setLoading(true);
    setError(null);
    setErrorDetails(null);
  }

  const loadDetails = useCallback(async (silent = false) => {
    if (!silent) { setLoading(true); setError(null); setErrorDetails(null); }
    try {
      const data = await serverManageRequest<ServerClientDetails>(mode, serverId, '/details');
      setDetails(data);
      setError(null);
      setErrorDetails(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED';
      const errMeta = err instanceof ServerManageError ? err.details : null;
      if (NON_READY_CODES.has(msg)) {
        setDetails(null);
        setError(msg);
        setErrorDetails(errMeta);
      } else if (!silent) {
        setError(msg);
        setErrorDetails(errMeta);
      } else {
        showError(msg);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [mode, serverId, showError]);

  useEffect(() => {
    let active = true;
    serverManageRequest<ServerClientDetails>(mode, serverId, '/details')
      .then((data) => {
        if (active) { setDetails(data); setError(null); setErrorDetails(null); }
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED';
        const errMeta = err instanceof ServerManageError ? err.details : null;
        if (NON_READY_CODES.has(msg)) setDetails(null);
        setError(msg);
        setErrorDetails(errMeta);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, serverId]);

  useEffect(() => {
    if (!error || !POLLING_CODES.has(error)) return;
    const intervalMs = error === 'ERR_SERVER_CREATING' ? 6000 : 8000;
    const timer = setInterval(() => { void loadDetails(true); }, intervalMs);
    return () => clearInterval(timer);
  }, [error, loadDetails]);

  const isSuspended = Boolean(details?.isSuspended || details?.status === 'suspended');
  const isReinstalling = Boolean(details?.status === 'reinstalling');
  const isRenewalExpired = mode !== 'admin' && Boolean(details?.renewal?.required && details?.renewal?.isExpired);
  const actionsDisabled =
    !details || isSuspended || isReinstalling || details.isInstalling || details.isTransferring;

  const consoleState = useServerConsole({ mode, serverId, enabled: Boolean(details) && !error && !isSuspended && !isReinstalling, onError: showError });
  const handlePower = async (signal: PowerSignal) => {
    const ok = await consoleState.sendPower(signal);
    if (ok) showSuccess(t('power.sent', { signal }));
  };

  const handleConfirmDelete = async () => {
    if (!details) return;
    if (mode === 'admin') {
      await serverManageRequest(mode, serverId, '', { method: 'DELETE' });
      showSuccess(tDashboard('deleteServerSuccess', { name: details.name }));
      router.push('/admin/servers');
      return;
    }
    const ok = await deleteServer(serverId, details.name);
    if (!ok) throw new Error('ERR_SERVER_DELETE_FAILED');
    router.push('/dashboard');
  };

  const handleAdminUnsuspend = async () => {
    if (mode !== 'admin' || unsuspending) return;
    const serverName = details?.name || errorDetails?.name || serverId;
    setUnsuspending(true);
    try {
      const res = await serverManageRequest<{ renewalExtendedHours?: number }>(mode, serverId, '/unsuspend', { method: 'POST' });
      const addedHours = Number(res?.renewalExtendedHours || 0);
      showSuccess(
        addedHours > 0
          ? tAdminServers('success.serverUnsuspendedRenewed', { name: serverName, hours: addedHours })
          : tAdminServers('success.serverUnsuspended', { name: serverName })
      );
      await loadDetails();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_UNSUSPEND_FAILED');
    } finally {
      setUnsuspending(false);
    }
  };

  if (loading && !details) {
    return <ServerManageSkeleton activeTab={activeTab} />;
  }

  if (error || !details) {
    const code = error || 'ERR_CLIENT_API_FAILED';
    const suspendedRenewal = code === 'ERR_SERVER_SUSPENDED_ACTION' ? errorDetails?.renewal : undefined;
    return (
      <>
        <ServerStatusState
          mode={mode}
          code={code}
          details={errorDetails}
          unsuspending={unsuspending}
          onRetry={() => void loadDetails()}
          onRenew={suspendedRenewal?.enabled && !suspendedRenewal.exempt ? () => setRenewOpen(true) : undefined}
          onUnsuspend={mode === 'admin' && code === 'ERR_SERVER_SUSPENDED_ACTION' ? () => void handleAdminUnsuspend() : undefined}
        />
        {renewOpen && suspendedRenewal && (
          <SuspendedRenewDrawer
            mode={mode}
            serverId={serverId}
            errorDetails={errorDetails}
            suspendedRenewal={suspendedRenewal}
            onClose={() => setRenewOpen(false)}
            onRenewed={() => void loadDetails()}
          />
        )}
      </>
    );
  }

  const canDelete = isServerOwnerOrAdmin(details.access) && !isSuspended && !details.isInstalling;
  const tabPermMap: Record<ServerManageTabKey, string> = {
    console: 'control.console',
    files: 'file.read',
    logs: 'activity.read',
  };
  const canViewActiveTab = hasServerPermission(details.access, tabPermMap[activeTab]);
  const firstAllowedTab = (['console', 'files', 'logs'] as ServerManageTabKey[]).find((tab) =>
    hasServerPermission(details.access, tabPermMap[tab])
  );
  const canRenew = Boolean(details.renewal?.enabled && !details.renewal.exempt && (!isSuspended || details.suspensionReason === 'renewal_expired'));

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6">
      <div className="flex flex-col space-y-5 sm:space-y-6">
        <ServerManageBanner
          details={details}
          currentState={consoleState.stats?.currentState || 'offline'}
          sendingPower={consoleState.sendingPower}
          actionsDisabled={actionsDisabled}
          onPower={handlePower}
          onRenew={canRenew ? () => setRenewOpen(true) : undefined}
        />

        <ServerNoticeBar
          mode={mode}
          details={details}
          isSuspended={isSuspended}
          isRenewalExpired={isRenewalExpired}
          isReinstalling={isReinstalling}
          unsuspending={unsuspending}
          onAdminUnsuspend={() => void handleAdminUnsuspend()}
        />

        <ServerPowerBar details={details} stats={consoleState.stats} history={consoleState.history} />

        <div className="flex flex-col items-start gap-4 lg:gap-8 lg:flex-row">
          <ServerManageTabNav
            activeTab={activeTab}
            activeModule={activeModule}
            access={details.access}
            panelUrl={details.panelUrl}
            canDelete={canDelete}
            onChangeTab={(tab) => {
              setActiveModule(null);
              router.push(tab === 'console' ? basePath : `${basePath}/${tab}`);
            }}
            onOpenModule={setActiveModule}
            onOpenSettings={() => setEditOpen(true)}
            onDelete={() => setDeleteOpen(true)}
          />

          <div className="w-full min-w-0 flex-1">
            {!canViewActiveTab ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                <AlertTriangle size={22} className="text-fg-dim" />
                <p className="text-sm font-medium text-foreground">{t('errors.noPermissionTitle')}</p>
                <p className="max-w-sm text-xs text-fg-dim">{t('errors.noPermissionDesc')}</p>
                {firstAllowedTab && (
                  <button
                    type="button"
                    onClick={() => router.push(firstAllowedTab === 'console' ? basePath : `${basePath}/${firstAllowedTab}`)}
                    className="mt-1 rounded-md border border-foreground/[0.1] bg-foreground/[0.04] px-3.5 py-1.5 text-xs font-medium text-foreground hover:bg-foreground/[0.08]"
                  >
                    {t(`tabs.${firstAllowedTab}`)}
                  </button>
                )}
              </div>
            ) : activeTab === 'console' ? (
              <ServerConsoleTab lines={consoleState.lines} sendingCommand={consoleState.sendingCommand} actionsDisabled={actionsDisabled} canSendCommand={mode !== 'admin' || isServerOwnerOrAdmin(details.access)} onConnect={consoleState.connectWs} onSendCommand={consoleState.sendCommand} />
            ) : activeTab === 'files' ? (
              <ServerFilesTab mode={mode} serverId={serverId} access={details.access} actionsDisabled={actionsDisabled} maxUploadBytes={details.maxUploadBytes} />
            ) : (
              <ServerActivityTab mode={mode} serverId={serverId} />
            )}
          </div>
        </div>
      </div>

      <ServerManageDrawers
        mode={mode}
        serverId={serverId}
        details={details}
        activeModule={activeModule}
        actionsDisabled={actionsDisabled}
        isSuspended={isSuspended}
        editOpen={editOpen}
        deleteOpen={deleteOpen}
        renewOpen={renewOpen}
        onCloseModule={() => setActiveModule(null)}
        onCloseEdit={() => setEditOpen(false)}
        onCloseDelete={() => setDeleteOpen(false)}
        onCloseRenew={() => setRenewOpen(false)}
        onRefreshDetails={() => loadDetails(true)}
        onReinstalled={() => { setEditOpen(false); setDetails(null); setError('ERR_SERVER_REINSTALLING'); }}
        onConfirmDelete={handleConfirmDelete}
      />
    </div>
  );
}
