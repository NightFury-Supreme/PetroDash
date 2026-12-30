'use client';

import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { getCachedUserSync, fetchCurrentUser } from '@/utils/userCache';
import { useTranslations } from 'next-intl';
import type { ServerClientDetails, ServerManageMode, ServerStatusDetails } from '@/hooks/server/manage';
import { EditServerDrawer } from '../EditServerDrawer';
import { AdminEditServerDrawer } from '../../admin/servers/AdminEditServerDrawer';
import { AdminRenewServerDrawer } from '../../admin/servers/AdminRenewServerDrawer';
import { RenewServerDrawer } from '../RenewServerDrawer';
import { ServerModuleDrawer, ServerManageModuleKey } from './ServerModuleDrawer';
import { isServerOwnerOrAdmin } from './subuserPermissions';

interface ServerManageDrawersProps {
  mode: ServerManageMode;
  serverId: string;
  details: ServerClientDetails;
  activeModule: ServerManageModuleKey | null;
  actionsDisabled: boolean;
  isSuspended: boolean;
  editOpen: boolean;
  deleteOpen: boolean;
  renewOpen: boolean;
  onCloseModule: () => void;
  onCloseEdit: () => void;
  onCloseDelete: () => void;
  onCloseRenew: () => void;
  onRefreshDetails: () => Promise<void>;
  onReinstalled: () => void;
  onConfirmDelete: () => Promise<void>;
}

export function ServerManageDrawers({
  mode,
  serverId,
  details,
  activeModule,
  actionsDisabled,
  isSuspended,
  editOpen,
  deleteOpen,
  renewOpen,
  onCloseModule,
  onCloseEdit,
  onCloseDelete,
  onCloseRenew,
  onRefreshDetails,
  onReinstalled,
  onConfirmDelete,
}: ServerManageDrawersProps) {
  const tDashboard = useTranslations('Dashboard');
  const ownerOrAdmin = isServerOwnerOrAdmin(details.access);
  const isSuspendedForRenewal = Boolean(isSuspended && details.suspensionReason === 'renewal_expired');

  return (
    <>
      <ServerModuleDrawer
        activeModule={activeModule}
        mode={mode}
        serverId={serverId}
        details={details}
        actionsDisabled={actionsDisabled}
        onClose={onCloseModule}
        onRefreshDetails={onRefreshDetails}
      />

      {ownerOrAdmin && mode === 'member' && (
        <EditServerDrawer
          isOpen={editOpen}
          serverId={serverId}
          onClose={onCloseEdit}
          onUpdate={onRefreshDetails}
          onReinstalled={onReinstalled}
        />
      )}
      {ownerOrAdmin && mode === 'admin' && (
        <AdminEditServerDrawer
          isOpen={editOpen}
          serverId={serverId}
          onClose={onCloseEdit}
          onUpdate={onRefreshDetails}
          onReinstalled={onReinstalled}
        />
      )}

      {mode === 'member' && details.renewal && (
        <RenewServerDrawer
          isOpen={renewOpen}
          serverId={serverId}
          serverName={details.name}
          renewal={details.renewal}
          userCoins={getCachedUserSync()?.coins}
          isSuspendedForRenewal={isSuspendedForRenewal}
          onClose={onCloseRenew}
          onRenewed={() => {
            void fetchCurrentUser({ force: true }).catch((err) => {
              console.warn('[ServerManageDrawers] failed to refresh user balance', err);
            });
            onRefreshDetails();
          }}
        />
      )}
      {mode === 'admin' && details.renewal && (
        <AdminRenewServerDrawer
          isOpen={renewOpen}
          serverId={serverId}
          serverName={details.name}
          renewal={details.renewal}
          isSuspendedForRenewal={isSuspendedForRenewal}
          onClose={onCloseRenew}
          onRenewed={onRefreshDetails}
        />
      )}

      <DeleteDrawer
        isOpen={deleteOpen}
        onClose={onCloseDelete}
        onConfirm={onConfirmDelete}
        entityType={tDashboard('deleteDrawerEntity')}
        entityName={details.name}
        entitySubText={details.locationName ? `${tDashboard('colNode')}: ${details.locationName}` : undefined}
        warningPoints={[tDashboard('warnPermDelete'), tDashboard('warnDataLost'), tDashboard('warnCannotUndo')]}
      />
    </>
  );
}

interface SuspendedRenewDrawerProps {
  mode: ServerManageMode;
  serverId: string;
  errorDetails: ServerStatusDetails | null;
  suspendedRenewal: NonNullable<ServerStatusDetails['renewal']>;
  onClose: () => void;
  onRenewed: () => void;
}

export function SuspendedRenewDrawer({
  mode,
  serverId,
  errorDetails,
  suspendedRenewal,
  onClose,
  onRenewed,
}: SuspendedRenewDrawerProps) {
  const serverName = errorDetails?.name || serverId;
  if (mode === 'member') {
    return (
      <RenewServerDrawer
        isOpen
        serverId={serverId}
        serverName={serverName}
        renewal={suspendedRenewal}
        userCoins={getCachedUserSync()?.coins}
        isSuspendedForRenewal
        onClose={onClose}
        onRenewed={() => {
          void fetchCurrentUser({ force: true }).catch((err) => {
            console.warn('[SuspendedRenewDrawer] failed to refresh user balance', err);
          });
          onRenewed();
        }}
      />
    );
  }
  return (
    <AdminRenewServerDrawer
      isOpen
      serverId={serverId}
      serverName={serverName}
      renewal={suspendedRenewal}
      isSuspendedForRenewal
      onClose={onClose}
      onRenewed={onRenewed}
    />
  );
}
