'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Clock, ChevronLeft, ChevronRight } from 'lucide-react';
import AdminServersTable from './AdminServersTable';
import { AdminQueueTabSkeleton } from '@/components/skeletons/admin/servers';
import type { AdminServer } from './types';

interface AdminServersQueueTabProps {
  queueServers: AdminServer[];
  queueLoading: boolean;
  queueError: string | null;
  queuePage: number;
  setQueuePage: React.Dispatch<React.SetStateAction<number>>;
  totalQueuePages: number;
  totalQueueServers: number;
  serversPerPage: number;
  onDelete: (id: string, name: string) => void;
  deleting: string | null;
}

export function AdminServersQueueTab({
  queueServers,
  queueLoading,
  queueError,
  queuePage,
  setQueuePage,
  totalQueuePages,
  totalQueueServers,
  serversPerPage,
  onDelete,
  deleting,
}: AdminServersQueueTabProps) {
  const t = useTranslations('admin.servers');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');

  if (queueLoading) {
    return <AdminQueueTabSkeleton />;
  }

  if (queueError) {
    const displayError = tErrorBackend.has(queueError) ? tErrorBackend(queueError) : queueError;
    return (
      <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-400">
        {tCommon('error')}: {displayError}
      </div>
    );
  }

  if (queueServers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <Clock size={36} className="mb-4 text-fg-faint" strokeWidth={1.5} />
        <h3 className="text-lg font-semibold text-fg-secondary mb-2">{t('empty.queueTitle')}</h3>
        <p className="text-sm text-fg-dim max-w-sm">{t('empty.queueDescription')}</p>
      </div>
    );
  }

  return (
    <div>
      <AdminServersTable
        servers={queueServers}
        onDelete={onDelete}
        onEdit={() => {}}
        deleting={deleting}
      />
      {totalQueuePages > 1 && (
        <div className="mt-5 flex items-center justify-between border-t border-foreground/[0.06] pt-5">
          <p className="text-[11px] text-foreground/20">
            {tCommon('showing')} {queueServers.length > 0 ? (queuePage - 1) * serversPerPage + 1 : 0}
            {' - '}
            {Math.min(queuePage * serversPerPage, totalQueueServers)} {tCommon('of')} {totalQueueServers}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={queuePage === 1 || queueLoading}
              onClick={() => setQueuePage((c) => Math.max(1, c - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-foreground/[0.07] text-foreground/30 transition hover:bg-foreground/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={tCommon('previousPage')}
            >
              <ChevronLeft size={14} />
            </button>
            <div className="flex items-center px-2">
              <span className="text-xs font-medium text-foreground/40">
                {queuePage} <span className="text-foreground/20 mx-1">/</span> {totalQueuePages}
              </span>
            </div>
            <button
              type="button"
              disabled={queuePage === totalQueuePages || queueLoading}
              onClick={() => setQueuePage((c) => Math.min(totalQueuePages, c + 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-foreground/[0.07] text-foreground/30 transition hover:bg-foreground/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={tCommon('nextPage')}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
