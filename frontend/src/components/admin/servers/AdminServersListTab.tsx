'use client';

import React from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Server as ServerIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import AdminServersTable from './AdminServersTable';
import { AdminServersTabSkeleton, AdminSuspendedTabSkeleton } from '@/components/skeletons/admin/servers';
import type { AdminServer } from './types';

interface AdminServersListTabProps {
  servers: AdminServer[];
  loading: boolean;
  page: number;
  setPage: React.Dispatch<React.SetStateAction<number>>;
  totalPages: number;
  totalServers: number;
  serversPerPage: number;
  onDelete: (id: string, name: string) => void;
  onEdit: (id: string) => void;
  onSuspend?: (server: AdminServer) => void;
  onUnsuspend?: (server: AdminServer) => void;
  onRenew?: (server: AdminServer) => void;
  deleting: string | null;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: React.ElementType;
  variant?: 'servers' | 'suspended';
  isAdmin?: boolean;
}

export function AdminServersListTab({
  servers,
  loading,
  page,
  setPage,
  totalPages,
  totalServers,
  serversPerPage,
  onDelete,
  onEdit,
  onSuspend,
  onUnsuspend,
  onRenew,
  deleting,
  emptyTitle,
  emptyDescription,
  emptyIcon: EmptyIcon = ServerIcon,
  variant = 'servers',
  isAdmin = true,
}: AdminServersListTabProps) {
  const t = useTranslations('admin.servers');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  if (loading) {
    return variant === 'suspended' ? <AdminSuspendedTabSkeleton /> : <AdminServersTabSkeleton />;
  }

  if (servers.length === 0) {
    return (
      <EmptyState
        icon={EmptyIcon}
        title={emptyTitle || t('empty.serversTitle')}
        description={emptyDescription || t('empty.serversDescription')}
      />
    );
  }

  return (
    <div>
      <AdminServersTable
        servers={servers}
        onDelete={onDelete}
        onEdit={onEdit}
        onSuspend={onSuspend}
        onUnsuspend={onUnsuspend}
        onRenew={onRenew}
        deleting={deleting}
        isAdmin={isAdmin}
      />
      {totalPages > 1 && (
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-foreground/[0.06] pt-5">
          <p className="text-[11px] text-fg-faint tabular-nums">
            {tCommon('showing')} {format.number(servers.length > 0 ? (page - 1) * serversPerPage + 1 : 0)}
            {' - '}
            {format.number(Math.min(page * serversPerPage, totalServers))} {tCommon('of')} {format.number(totalServers)}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page === 1 || loading}
              onClick={() => setPage((c) => Math.max(1, c - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-foreground/[0.08] text-fg-dim transition hover:bg-foreground/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={tCommon('previousPage')}
            >
              <ChevronLeft size={14} className="rtl:rotate-180" />
            </button>
            <div className="flex items-center px-2">
              <span className="text-xs font-medium text-fg-secondary tabular-nums">
                {format.number(page)} <span className="text-fg-faint mx-1">/</span> {format.number(totalPages)}
              </span>
            </div>
            <button
              type="button"
              disabled={page === totalPages || loading}
              onClick={() => setPage((c) => Math.min(totalPages, c + 1))}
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
