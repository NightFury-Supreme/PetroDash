'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Users } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { AdminUserTableRow } from './AdminUserTableRow';
import { AdminUsersTableSkeleton } from '@/components/skeletons/admin/user';
import type { AdminUserListItem } from '@/hooks/admin/users/types';

interface UsersTableProps {
  users: AdminUserListItem[];
  onDelete: (id: string, username: string, email?: string) => void;
  onToggleBan?: (user: AdminUserListItem) => void;
  onOpenBan?: (user: AdminUserListItem) => void;
  onOpenUnban?: (user: AdminUserListItem) => void;
  banningUserId: string | null;
  deletingUserId: string | null;
  loading?: boolean;
  actorRole?: string;
}

export function UsersTable({
  users,
  onDelete,
  onToggleBan,
  onOpenBan,
  onOpenUnban,
  banningUserId,
  deletingUserId,
  loading = false,
  actorRole = 'admin',
}: UsersTableProps) {
  const t = useTranslations('admin.users');

  return (
    <div>
      <div className="w-full">
        <div className="hidden gap-3 lg:grid lg:grid-cols-[1.6fr_1.1fr_84px_76px_90px_116px] border-b border-foreground/[0.06] px-4 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/30">
          <span>{t('user')}</span>
          <span>{t('userId')}</span>
          <span>{t('status')}</span>
          <span>{t('servers')}</span>
          <span>{t('coins')}</span>
          <span className="text-end">{t('actions')}</span>
        </div>
        {loading && users.length === 0 ? (
          <AdminUsersTableSkeleton showHeader={false} rows={8} />
        ) : (
          <div className={`divide-y divide-line border-y border-foreground/[0.06] lg:border-t-0 ${loading && users.length > 0 ? 'opacity-60 transition-opacity pointer-events-none' : ''}`}>
            {users.length === 0 ? (
              <EmptyState icon={Users} title={t('noUsersFound')} />
            ) : (
            users.map((user) => (
              <AdminUserTableRow
                key={user.id}
                user={user}
                onDelete={onDelete}
                onToggleBan={onToggleBan}
                onOpenBan={onOpenBan}
                onOpenUnban={onOpenUnban}
                banningUserId={banningUserId}
                deletingUserId={deletingUserId}
                actorRole={actorRole}
              />
            ))
          )}
        </div>
        )}
      </div>
    </div>
  );
}

export default UsersTable;
