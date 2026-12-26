'use client';

import React from 'react';
import { Settings, Trash, Loader2, PauseCircle, PlayCircle } from 'lucide-react';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { useTranslations } from 'next-intl';
import type { AdminServer } from './types';

interface AdminServerRowActionsProps {
  server: AdminServer;
  statusLower?: string;
  isDownOrUnreachable: boolean;
  onEdit: (id: string) => void;
  onDelete: (id: string, name: string) => void;
  onSuspend?: (server: AdminServer) => void;
  onUnsuspend?: (server: AdminServer) => void;
  deleting: string | null;
}

export function AdminServerRowActions({
  server,
  statusLower,
  isDownOrUnreachable,
  onEdit,
  onDelete,
  onSuspend,
  onUnsuspend,
  deleting,
}: AdminServerRowActionsProps) {
  const t = useTranslations('admin.servers');

  const isSuspended = server.suspended || statusLower === 'suspended';

  return (
    <div
      className="min-w-0 lg:text-right mt-2 lg:mt-0"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="flex lg:justify-end gap-2">
        {statusLower !== 'queued' && statusLower !== 'error' && (
          <>
            {isSuspended ? (
              <>
                <RowActionButton
                  variant="default"
                  onClick={() => onEdit(server.id)}
                  title={t('editServer')}
                >
                  <Settings size={15} />
                </RowActionButton>

                {onUnsuspend && (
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

                {onSuspend && (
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
      </div>
    </div>
  );
}
