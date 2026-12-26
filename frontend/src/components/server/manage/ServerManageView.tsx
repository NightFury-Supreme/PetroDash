'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/routing';
import { RefreshCw, Server, AlertTriangle } from 'lucide-react';
import { ServerManageSkeleton } from '@/components/skeletons/server/manage';
import { ErrorState, DashboardButton, ErrorDescription } from '@/components/ui/ErrorState';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { useToast } from '@/components/ui/ToastProvider';
import { useServerDelete } from '@/hooks/server';
import { getCachedUserSync, fetchCurrentUser } from '@/utils/userCache';
import { RenewServerDrawer } from '../RenewServerDrawer';
import { serverManageRequest, useServerConsole } from '@/hooks/server/manage';
import type { PowerSignal, ServerClientDetails, ServerManageMode } from '@/hooks/server/manage';
import { ServerManageBanner } from './ServerManageBanner';
import { ServerPowerBar } from './ServerPowerBar';
import { ServerManageTabNav, ServerManageTabKey } from './ServerManageTabNav';
import { ServerModuleDrawer, ServerManageModuleKey } from './ServerModuleDrawer';
import { ServerConsoleTab } from './ServerConsoleTab';
import { ServerFilesTab } from './ServerFilesTab';
import { ServerActivityTab } from './ServerActivityTab';
import { hasServerPermission, isServerOwnerOrAdmin } from './subuserPermissions';

const EditServerDrawer = dynamic(() => import('../EditServerDrawer').then((m) => m.EditServerDrawer), { ssr: false });
const AdminEditServerDrawer = dynamic(() => import('../../admin/servers/AdminEditServerDrawer').then((m) => m.AdminEditServerDrawer), { ssr: false });

interface ServerManageViewProps {
  mode: ServerManageMode;
  serverId: string;
}

export function ServerManageView({ mode, serverId }: ServerManageViewProps) {
  const t = useTranslations('ServerManage');
  const tDashboard = useTranslations('Dashboard');
  const tCommon = useTranslations('Common');
  const router = useRouter();
  const pathname = usePathname();
  const { showError, showSuccess } = useToast();
  const { deleteServer } = useServerDelete();

  const [details, setDetails] = useState<ServerClientDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeModule, setActiveModule] = useState<ServerManageModuleKey | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);

  const normalizedPath = pathname.replace(/\/+$/, '');
  const activeTab: ServerManageTabKey =
    normalizedPath.endsWith('/files') || normalizedPath.endsWith('/file') ? 'files'
    : normalizedPath.endsWith('/logs') ? 'logs' : 'console';
  const basePath = mode === 'admin' ? `/admin/servers/${encodeURIComponent(serverId)}` : `/servers/${encodeURIComponent(serverId)}`;

  const targetKey = `${mode}:${serverId}`;
  const [prevKey, setPrevKey] = useState(targetKey);
  if (prevKey !== targetKey) { setPrevKey(targetKey); setLoading(true); setError(null); }

  const loadDetails = useCallback(async (silent = false) => {
    if (!silent) { setLoading(true); setError(null); }
    try {
      const data = await serverManageRequest<ServerClientDetails>(mode, serverId, '/details');
      setDetails(data); setError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED';
      if (msg === 'ERR_SERVER_REINSTALLING') { setDetails(null); setError(msg); }
      else if (!silent) setError(msg); else showError(msg);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [mode, serverId, showError]);

  useEffect(() => {
    let active = true;
    serverManageRequest<ServerClientDetails>(mode, serverId, '/details')
      .then((data) => { if (active) { setDetails(data); setError(null); } })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED';
        if (msg === 'ERR_SERVER_REINSTALLING') setDetails(null);
        setError(msg);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, serverId]);

  useEffect(() => {
    if (error !== 'ERR_SERVER_REINSTALLING') return;
    const timer = setInterval(() => { void loadDetails(true); }, 10000);
    return () => clearInterval(timer);
  }, [error, loadDetails]);

  const isSuspended = Boolean(details?.isSuspended || details?.status === 'suspended');
  const isReinstalling = Boolean(details?.status === 'reinstalling');
  const isRenewalExpired = mode !== 'admin' && Boolean(details?.renewal?.required && details?.renewal?.isExpired);
  const actionsDisabled =
    !details || isSuspended || isReinstalling || details.isInstalling || details.isTransferring;

  const consoleState = useServerConsole({
    mode,
    serverId,
    enabled: Boolean(details) && !error,
    onError: showError,
  });

  const handlePower = async (signal: PowerSignal) => {
    const ok = await consoleState.sendPower(signal);
    if (ok) {
      showSuccess(t('power.sent', { signal }));
    }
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
    if (!ok) {
      throw new Error('ERR_SERVER_DELETE_FAILED');
    }
    router.push('/dashboard');
  };

  if (loading && !details) {
    return <ServerManageSkeleton activeTab={activeTab} />;
  }

  if (error || !details) {
    const code = error || 'ERR_CLIENT_API_FAILED';
    const notConfigured = code === 'ERR_CLIENT_API_NOT_CONFIGURED';
    const isReinstalling = code === 'ERR_SERVER_REINSTALLING';
    return (
      <div className="min-h-screen bg-background">
        <ErrorState
          fullScreen={false}
          icon={<Server strokeWidth={1.5} className="h-16 w-16 sm:h-20 sm:w-20" />}
          kicker={isReinstalling ? tDashboard('statusReinstalling') : tCommon('errors.loadError')}
          title={notConfigured ? t('errors.notConfiguredTitle') : isReinstalling ? t('errors.reinstallingTitle') : t('errors.loadFailedTitle')}
          errorString={code}
          description={notConfigured ? <p>{t('errors.notConfiguredDesc')}</p> : isReinstalling ? <p>{t('errors.reinstallingDesc')}</p> : <ErrorDescription error={code} topic="Server" />}
          buttons={
            <>
              <button type="button" onClick={() => void loadDetails()} className="flex items-center gap-2 rounded-md bg-[#FF5722] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#ff6939]">
                <RefreshCw className="h-3.5 w-3.5" /> {tCommon('retry')}
              </button>
              <DashboardButton variant="secondary" />
            </>
          }
        />
      </div>
    );
  }

  const canDelete = isServerOwnerOrAdmin(details.access) && !isSuspended && !details.isInstalling;
  const tabPermMap: Record<ServerManageTabKey, string> = {
    console: 'control.console',
    files: 'file.read',
    logs: 'activity.read',
  };
  const canViewActiveTab = hasServerPermission(details.access, tabPermMap[activeTab]);
  const ownerOrAdmin = isServerOwnerOrAdmin(details.access);
  const firstAllowedTab = (['console', 'files', 'logs'] as ServerManageTabKey[]).find((tab) =>
    hasServerPermission(details.access, tabPermMap[tab])
  );

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6">
      <div className="flex flex-col space-y-6">
        <ServerManageBanner
          details={details}
          currentState={consoleState.stats?.currentState || 'offline'}
          sendingPower={consoleState.sendingPower}
          actionsDisabled={actionsDisabled}
          onPower={handlePower}
          onRenew={mode === 'member' ? () => setRenewOpen(true) : undefined}
        />

        {(isSuspended || isRenewalExpired || isReinstalling || details.isNodeUnderMaintenance || details.isInstalling || details.isTransferring) && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
            <AlertTriangle size={14} className="shrink-0" />
            <span>
              {isSuspended ? t('errors.suspendedNotice')
                : isRenewalExpired ? t('errors.renewalExpiredNotice')
                : isReinstalling || details.isInstalling ? t('errors.reinstallingDesc')
                : details.isTransferring ? t('errors.transferringNotice')
                : t('errors.maintenanceNotice')}
            </span>
          </div>
        )}

        <ServerPowerBar details={details} stats={consoleState.stats} history={consoleState.history} />

        <div className="flex flex-col items-start gap-8 lg:flex-row">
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
              <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-6 py-16 text-center">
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
              <ServerConsoleTab
                lines={consoleState.lines}
                sendingCommand={consoleState.sendingCommand}
                actionsDisabled={actionsDisabled}
                onConnect={consoleState.connectWs}
                onSendCommand={consoleState.sendCommand}
              />
            ) : activeTab === 'files' ? (
              <ServerFilesTab mode={mode} serverId={serverId} access={details.access} actionsDisabled={actionsDisabled} maxUploadBytes={details.maxUploadBytes} />
            ) : (
              <ServerActivityTab mode={mode} serverId={serverId} />
            )}
          </div>
        </div>
      </div>

      <ServerModuleDrawer
        activeModule={activeModule}
        mode={mode}
        serverId={serverId}
        details={details}
        actionsDisabled={actionsDisabled}
        onClose={() => setActiveModule(null)}
        onRefreshDetails={() => loadDetails(true)}
      />

      {ownerOrAdmin && editOpen && mode === 'member' && (
        <EditServerDrawer serverId={serverId} onClose={() => setEditOpen(false)} onUpdate={() => void loadDetails(true)} onReinstalled={() => { setEditOpen(false); setDetails(null); setError('ERR_SERVER_REINSTALLING'); }} />
      )}
      {ownerOrAdmin && editOpen && mode === 'admin' && (
        <AdminEditServerDrawer serverId={serverId} onClose={() => setEditOpen(false)} onUpdate={() => void loadDetails(true)} onReinstalled={() => { setEditOpen(false); setDetails(null); setError('ERR_SERVER_REINSTALLING'); }} />
      )}

      {mode === 'member' && renewOpen && details.renewal && (
        <RenewServerDrawer
          isOpen
          serverId={serverId}
          serverName={details.name}
          renewal={details.renewal}
          userCoins={getCachedUserSync()?.coins}
          isSuspendedForRenewal={Boolean(isSuspended && details.suspensionReason === 'renewal_expired')}
          onClose={() => setRenewOpen(false)}
          onRenewed={() => { void fetchCurrentUser({ force: true }).catch((err) => { console.warn('[ServerManageView] failed to refresh user balance', err); }); void loadDetails(true); }}
        />
      )}

      <DeleteDrawer
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        entityType={tDashboard('deleteDrawerEntity')}
        entityName={details.name}
        entitySubText={details.locationName ? `${tDashboard('colNode')}: ${details.locationName}` : undefined}
        warningPoints={[tDashboard('warnPermDelete'), tDashboard('warnDataLost'), tDashboard('warnCannotUndo')]}
      />
    </div>
  );
}
