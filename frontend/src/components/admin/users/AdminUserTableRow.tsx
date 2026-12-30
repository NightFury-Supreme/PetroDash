'use client';

import React from 'react';
import { Server, Coins } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { useFormatter, useTranslations } from 'next-intl';
import { RankBadge, StatusIndicator, UserAvatar } from '@/components/ui';
import { AdminUserRowActions } from './AdminUserRowActions';
import { canModerateTargetUser, isAdminRole } from '@/utils/roles';
import type { AdminUserListItem } from '@/hooks/admin/users/types';

export interface AdminUserRowData {
  id: string;
  username: string;
  email: string;
  role?: string;
  coins?: number;
  serverCount?: number;
  serversCount?: number;
  profilePicture?: string;
  ban?: {
    isBanned?: boolean;
    reason?: string;
    until?: string | null;
  };
  oauthProviders?: {
    discord?: { id?: string; avatar?: string };
    google?: { picture?: string };
  };
  [key: string]: unknown;
}

interface AdminUserTableRowProps {
  user: AdminUserListItem;
  onDelete: (id: string, username: string, email?: string) => void;
  onToggleBan?: (user: AdminUserListItem) => void;
  onOpenBan?: (user: AdminUserListItem) => void;
  onOpenUnban?: (user: AdminUserListItem) => void;
  banningUserId: string | null;
  deletingUserId: string | null;
  actorRole?: string;
}

export function AdminUserTableRow({
  user,
  onDelete,
  onToggleBan,
  onOpenBan,
  onOpenUnban,
  banningUserId,
  deletingUserId,
  actorRole = 'admin',
}: AdminUserTableRowProps) {
  const t = useTranslations('admin.users');
  const format = useFormatter();

  const isBanned = Boolean(user.ban?.isBanned);
  const userAvatar = user.profilePicture || '';

  return (
    <div className="group flex flex-col gap-3 px-4 py-4 transition hover:bg-foreground/[0.015] lg:grid lg:gap-3 lg:py-5 lg:grid-cols-[1.6fr_1.1fr_84px_76px_90px_116px] lg:items-center">
      <div className="flex items-start justify-between gap-3 lg:contents">
        <div className="min-w-0">
          <Link
            href={`/admin/users/${user.id}`}
            className="flex items-center gap-2.5 group/link w-fit max-w-full"
          >
            <UserAvatar
              src={userAvatar}
              username={user.username}
              email={user.email}
              size="md"
              rounded="full"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="text-sm lg:text-xs font-medium text-foreground lg:text-fg-secondary group-hover/link:text-[#FF5722] transition-colors truncate">
                  {user.username}
                </p>
                <RankBadge rank={user.role || 'user'} size="sm" />
              </div>
              <p className="text-xs lg:text-[10px] text-fg-dim lg:text-fg-subtle truncate">
                {user.email}
              </p>
            </div>
          </Link>
        </div>

        <div className="shrink-0 pt-0.5 lg:hidden">
          <StatusIndicator status={isBanned ? 'banned' : 'active'} label={isBanned ? t('banned') : t('active')} size="sm" />
        </div>
      </div>

      <div className="hidden lg:block min-w-0">
        <span
          className="block truncate font-mono text-[10px] text-fg-subtle tracking-tight"
          title={user.id}
        >
          {user.id}
        </span>
      </div>

      <div className="hidden lg:block min-w-0">
        <StatusIndicator status={isBanned ? 'banned' : 'active'} label={isBanned ? t('banned') : t('active')} />
      </div>

      <div className="flex items-center justify-between gap-3 ps-[42px] lg:contents lg:ps-0">
        <div className="flex items-center gap-4 min-w-0 lg:contents">
          <div className="min-w-0 flex items-center gap-1.5 font-normal text-fg-secondary lg:text-fg-body text-xs lg:text-sm tabular-nums">
            <Server size={13} strokeWidth={1.5} className="shrink-0 text-fg-dim lg:text-foreground" />
            <span className="truncate">{format.number(user.serverCount ?? 0)}</span>
          </div>

          <div className="min-w-0 flex items-center gap-1.5 font-normal text-fg-secondary lg:text-fg-body text-xs lg:text-sm tabular-nums">
            <Coins size={13} strokeWidth={1.5} className="shrink-0 text-fg-dim lg:text-foreground" />
            <span className="truncate">{format.number(user.coins ?? 0)}</span>
          </div>
        </div>

        <AdminUserRowActions
          user={user}
          onDelete={onDelete}
          onToggleBan={onToggleBan}
          onOpenBan={onOpenBan}
          onOpenUnban={onOpenUnban}
          banningUserId={banningUserId}
          deletingUserId={deletingUserId}
          canDelete={isAdminRole(actorRole)}
          canBan={canModerateTargetUser(actorRole, user.role)}
        />
      </div>
    </div>
  );
}
