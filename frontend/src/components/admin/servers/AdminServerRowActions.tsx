'use client';

import React from 'react';
import { Settings, Trash, Loader2, PauseCircle, PlayCircle, RefreshCw } from 'lucide-react';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { useTranslations } from 'next-intl';
import { isStaffOrAdmin } from '@/utils/roles';
import type { AdminServer } from './types';

interface AdminServerRowActionsProps {
  server: AdminServer;
  statusLower?: string;
  isDownOrUnreachable: boolean;
  onEdit: (id: string) => void;
  onDelete: (id: string, name: string) => void;
  onSuspend?: (server: AdminServer) => void;
  onUnsuspend?: (server: AdminServer) => void;
  onRenew?: (server: AdminServer) => void;
  deleting: string | null;
  isAdmin?: boolean;
}

export function AdminServerRowActions({
  server,
  statusLower,
  isDownOrUnreachable,
  onEdit,
  onDelete,
  onSuspend,
  onUnsuspend,
  onRenew,
  deleting,
  isAdmin = true,
}: AdminServerRowActionsProps) {
  const t = useTranslations('admin.servers');

  const isSuspended = server.suspended || statusLower === 'suspended';
  const ownerIsTeam = isStaffOrAdmin(server.userId?.role);
  const blockedStaffUnsuspend =
    !isAdmin && (server.suspensionReason === 'renewal_expired' || server.suspensionReason === 'account_banned');
  const canSuspend = Boolean(onSuspend && (isAdmin || !ownerIsTeam));
  const canUnsuspend = Boolean(onUnsuspend && (isAdmin || (!ownerIsTeam && !blockedStaffUnsuspend)));
  const canRenew = Boolean(
    onRenew &&
    server.renewal?.enabled &&
    !server.renewal.exempt &&
    statusLower !== 'queued' &&
    statusLower !== 'creating' &&
    statusLower !== 'reinstalling' &&
    statusLower !== 'error' &&
    (!isSuspended || server.suspensionReason === 'renewal_expired')
  );

  return (
    <div
      className="min-w-0 pt-1 lg:pt-0 lg:text-end"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="flex justify-end items-center gap-1.5">
        {isAdmin && canRenew && (
          <RowActionButton
            variant="default"
            onClick={() => onRenew?.(server)}
            title={t('renewal.extend')}
          >
            <RefreshCw size={15} />
          </RowActionButton>
        )}
        {statusLower !== 'queued' && statusLower !== 'error' && (
          <>
            {isSuspended ? (
              <>
                {isAdmin && (
                  <RowActionButton
                    variant="default"
                    onClick={() => onEdit(server.id)}
                    title={t('editServer')}
                  >
                    <Settings size={15} />
                  </RowActionButton>
                )}

                {canUnsuspend && onUnsuspend && (
                  <RowActionButton
                    variant="default"
                    onClick={() => onUnsuspend(server)}
                    title={t('unsuspendServer')}
                  >
                    <PlayCircle size={15} />
                  </RowActionButton>
                )}
              </>
            ) : (
              <>
                {isAdmin && (
                  <RowActionButton
                    variant="default"
                    onClick={() => onEdit(server.id)}
                    disabled={statusLower === 'creating' || statusLower === 'reinstalling' || isDownOrUnreachable}
                    title={
                      statusLower === 'creating' || statusLower === 'reinstalling'
                        ? t('cannotEditState')
                        : isDownOrUnreachable
                        ? t('cannotEditUnreachable')
                        : t('editServer')
                    }
                  >
                    <Settings size={15} />
                  </RowActionButton>
                )}

                {canSuspend && onSuspend && (
                  <RowActionButton
                    variant="default"
                    onClick={() => onSuspend(server)}
                    disabled={statusLower === 'creating' || statusLower === 'reinstalling'}
                    title={t('suspendServer')}
                  >
                    <PauseCircle size={15} />
                  </RowActionButton>
                )}
              </>
            )}
          </>
        )}

        {isAdmin && (
          <RowActionButton
            variant="danger"
            onClick={() => onDelete(server.id, server.name)}
            disabled={deleting === server.id || statusLower === 'creating' || statusLower === 'reinstalling'}
            title={statusLower === 'creating' || statusLower === 'reinstalling' ? t('cannotDeleteCreating') : t('deleteServer')}
          >
            {deleting === server.id ? (
              <Loader2 size={15} className="animate-spin text-red-500" />
            ) : (
              <Trash size={15} />
            )}
          </RowActionButton>
        )}
      </div>
    </div>
  );
}
