'use client';

import React from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Clock, ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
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
  isAdmin?: boolean;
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
  isAdmin = true,
}: AdminServersQueueTabProps) {
  const t = useTranslations('admin.servers');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const format = useFormatter();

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
      <EmptyState
        icon={Clock}
        title={t('empty.queueTitle')}
        description={t('empty.queueDescription')}
      />
    );
  }

  return (
    <div>
      <AdminServersTable
        servers={queueServers}
        onDelete={onDelete}
        onEdit={() => {}}
        deleting={deleting}
        isAdmin={isAdmin}
      />
      {totalQueuePages > 1 && (
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-foreground/[0.06] pt-5">
          <p className="text-[11px] text-fg-faint tabular-nums">
            {tCommon('showing')} {format.number(queueServers.length > 0 ? (queuePage - 1) * serversPerPage + 1 : 0)}
            {' - '}
            {format.number(Math.min(queuePage * serversPerPage, totalQueueServers))} {tCommon('of')} {format.number(totalQueueServers)}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={queuePage === 1 || queueLoading}
              onClick={() => setQueuePage((c) => Math.max(1, c - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-foreground/[0.08] text-fg-dim transition hover:bg-foreground/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={tCommon('previousPage')}
            >
              <ChevronLeft size={14} className="rtl:rotate-180" />
            </button>
            <div className="flex items-center px-2">
              <span className="text-xs font-medium text-fg-secondary tabular-nums">
                {format.number(queuePage)} <span className="text-fg-faint mx-1">/</span> {format.number(totalQueuePages)}
              </span>
            </div>
            <button
              type="button"
              disabled={queuePage === totalQueuePages || queueLoading}
              onClick={() => setQueuePage((c) => Math.min(totalQueuePages, c + 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-foreground/[0.08] text-fg-dim transition hover:bg-foreground/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={tCommon('nextPage')}
            >
              <ChevronRight size={14} className="rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
