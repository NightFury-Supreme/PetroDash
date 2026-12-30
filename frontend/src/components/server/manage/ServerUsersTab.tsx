'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { Plus, Edit2, Trash2, Loader2, ShieldCheck, Users } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useToast } from '@/components/ui/ToastProvider';
import { serverManageRequest } from '@/hooks/server/manage';
import type {
  ServerAccess,
  ServerManageMode,
  ServerSubuser,
  SubuserBatchResponse,
  SubuserCandidate,
} from '@/hooks/server/manage';
import { SubuserPicker } from './SubuserPicker';
import { SubuserPermissionsEditor } from './SubuserPermissionsEditor';
import { hasServerPermission } from './subuserPermissions';
import {
  DRAWER_FOOTER_SECONDARY_BTN,
  DRAWER_HEADER_ROW,
  DRAWER_PRIMARY_BTN,
  DRAWER_ROW_ITEM,
  DRAWER_ROW_LIST,
} from './drawerTableStyles';

interface ServerUsersTabProps {
  mode: ServerManageMode;
  serverId: string;
  access?: ServerAccess;
  actionsDisabled: boolean;
  footerTarget?: HTMLElement | null;
}

export function ServerUsersTab({ mode, serverId, access, actionsDisabled, footerTarget }: ServerUsersTabProps) {
  const canCreate = hasServerPermission(access, 'user.create');
  const canUpdate = hasServerPermission(access, 'user.update');
  const canDelete = hasServerPermission(access, 'user.delete');
  const allowedPermissions = access && access.role === 'subuser' ? access.permissions : null;
  const t = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const tBackendErrors = useTranslations('BackendErrors');
  const { showError, showSuccess } = useToast();
  const [users, setUsers] = useState<ServerSubuser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ServerSubuser | null>(null);
  const [selectedUsers, setSelectedUsers] = useState<SubuserCandidate[]>([]);
  const [permissions, setPermissions] = useState<string[]>(['control.console']);
  const [deleting, setDeleting] = useState<ServerSubuser | null>(null);
  const targetKey = `${mode}:${serverId}`;
  const [prevKey, setPrevKey] = useState(targetKey);
  if (prevKey !== targetKey) { setPrevKey(targetKey); setLoading(true); }

  const loadUsers = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await serverManageRequest<{ data: ServerSubuser[] }>(mode, serverId, '/users');
      setUsers(res.data || []);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [mode, serverId, showError]);

  useEffect(() => {
    let active = true;
    serverManageRequest<{ data: ServerSubuser[] }>(mode, serverId, '/users')
      .then((res) => { if (active) setUsers(res.data || []); })
      .catch((err) => { if (active) showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, serverId, showError]);

  const openInvite = () => {
    setEditing(null);
    setSelectedUsers([]);
    setPermissions(['control.console']);
    setDrawerOpen(true);
  };

  const openEdit = (user: ServerSubuser) => {
    setEditing(user);
    setSelectedUsers([]);
    setPermissions(user.permissions || []);
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (permissions.length === 0) return;
    if (!editing && selectedUsers.length === 0) return;
    setBusy(true);
    try {
      if (editing) {
        await serverManageRequest(mode, serverId, `/users/${editing.uuid}`, {
          method: 'POST',
          body: JSON.stringify({ permissions }),
        });
        showSuccess(t('users.saved'));
        setDrawerOpen(false);
        await loadUsers(true);
        return;
      }

      const res = await serverManageRequest<SubuserBatchResponse>(mode, serverId, '/users', {
        method: 'POST',
        body: JSON.stringify({
          users: selectedUsers.map((item) => item.identifier),
          permissions,
        }),
      });
      const invitedCount = res.invited?.length || 0;
      const failed = res.failed || [];

      if (invitedCount > 0) {
        showSuccess(
          invitedCount === 1
            ? t('users.invited')
            : t('users.invitedBatch', { count: invitedCount })
        );
      }
      if (failed.length > 0) {
        showError(
          t('users.invitedPartialFailed', {
            items: failed.map((f) => `${f.input} (${tBackendErrors.has(f.error) ? tBackendErrors(f.error) : f.error})`).join(', '),
          })
        );
      }
      setDrawerOpen(false);
      await loadUsers(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setBusy(false);
    }
  };

  const footerContent = (
    <div className="flex w-full items-center justify-end gap-2">
      <button type="button" disabled={actionsDisabled || !canCreate} onClick={openInvite} className={DRAWER_PRIMARY_BTN}>
        <Plus size={14} /> {t('users.invite')}
      </button>
    </div>
  );

  const canSubmit = !busy && permissions.length > 0 && (Boolean(editing) || selectedUsers.length > 0);

  return (
    <div className="w-full font-sans">
      <div className={`${DRAWER_HEADER_ROW} sm:grid-cols-[minmax(0,1fr)_82px_40px_60px]`}>
        <span>{tCommon('user')}</span>
        <span>{t('users.permissions')}</span>
        <span>{t('users.twoFactor')}</span>
        <span className="text-end">{tCommon('action')}</span>
      </div>

      <div className={DRAWER_ROW_LIST}>
        {loading ? (
          <div className="flex justify-center py-16 text-fg-dim">
            <Loader2 size={20} className="animate-spin" />
          </div>
        ) : users.length === 0 ? (
          <EmptyState icon={Users} title={t('users.empty')} />
        ) : (
          users.map((u) => (
            <div
              key={u.uuid}
              className={`${DRAWER_ROW_ITEM} grid-cols-[minmax(0,1fr)_auto] items-center sm:grid-cols-[minmax(0,1fr)_82px_40px_60px]`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <UserAvatar src={u.image} username={u.username} size="md" />
                <div className="min-w-0 space-y-0.5">
                  <div className="truncate text-xs font-medium text-foreground/85">{u.username}</div>
                  <div className="truncate font-mono text-[11px] text-fg-dim">{u.email}</div>
                  <div className="flex items-center gap-2 pt-0.5 text-[10px] text-fg-dim sm:hidden">
                    <span>{u.permissions.length} {t('users.permissions').toLowerCase()}</span>
                    {u.twoFactorEnabled && <ShieldCheck size={12} className="text-status-success" />}
                  </div>
                </div>
              </div>
              <div className="hidden font-mono text-xs text-fg-secondary sm:block">{u.permissions.length}</div>
              <div className="hidden sm:block">
                {u.twoFactorEnabled ? (
                  <ShieldCheck size={14} className="text-status-success" />
                ) : (
                  <span className="text-[11px] text-fg-dim">-</span>
                )}
              </div>
              <div className="flex items-center justify-end gap-0.5">
                <RowActionButton disabled={actionsDisabled || !canUpdate} title={t('users.edit')} onClick={() => openEdit(u)}>
                  <Edit2 size={13} />
                </RowActionButton>
                <RowActionButton variant="danger" disabled={actionsDisabled || !canDelete} title={tCommon('delete')} onClick={() => setDeleting(u)}>
                  <Trash2 size={13} />
                </RowActionButton>
              </div>
            </div>
          ))
        )}
      </div>

      <Drawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? t('users.edit') : t('users.invite')}
        subtitle={editing ? t('users.editSubtitle') : t('users.formSubtitle')}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 truncate text-[11px] tabular-nums text-fg-dim">
              {editing
                ? t('users.summaryPerms', { perms: permissions.length })
                : t('users.summaryUsersPerms', { users: selectedUsers.length, perms: permissions.length })}
            </div>
            <div className="ms-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={() => setDrawerOpen(false)} className={DRAWER_FOOTER_SECONDARY_BTN}>
                {t('common.cancel')}
              </button>
              <button type="submit" form="subuser-form" disabled={!canSubmit} className={DRAWER_PRIMARY_BTN}>
                {busy && <Loader2 size={14} className="animate-spin shrink-0" />}
                {editing
                  ? t('common.save')
                  : selectedUsers.length > 1
                    ? t('users.inviteCount', { count: selectedUsers.length })
                    : t('users.invite')}
              </button>
            </div>
          </div>
        }
      >
        <form id="subuser-form" onSubmit={handleSave} className="space-y-5">
          {editing ? (
            <div className="flex items-center justify-between gap-3 pb-1">
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar src={editing.image} username={editing.username} size="md" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-foreground">{editing.username}</div>
                  <div className="truncate font-mono text-[11px] text-fg-dim">{editing.email}</div>
                </div>
              </div>
              {editing.twoFactorEnabled && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded bg-foreground/[0.05] px-2 py-0.5 text-[10px] font-medium text-fg-secondary">
                  <ShieldCheck size={12} className="text-status-success" /> {t('users.twoFactor')}
                </span>
              )}
            </div>
          ) : (
            <SubuserPicker
              mode={mode}
              serverId={serverId}
              selected={selectedUsers}
              existingEmails={users.map((u) => u.email)}
              existingUsernames={users.map((u) => u.username)}
              onChange={setSelectedUsers}
            />
          )}

          <SubuserPermissionsEditor
            permissions={permissions}
            allowedPermissions={allowedPermissions}
            onChange={setPermissions}
          />
        </form>
      </Drawer>

      <DeleteDrawer
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await serverManageRequest(mode, serverId, `/users/${deleting.uuid}`, { method: 'DELETE' });
          showSuccess(t('users.deleted'));
          await loadUsers(true);
        }}
        entityType={t('users.deleteEntity')}
        entityName={deleting?.username || deleting?.email || ''}
        warningPoints={[t('users.warnDelete'), t('users.warnCannotUndo')]}
      />

      {footerTarget ? createPortal(footerContent, footerTarget) : null}
    </div>
  );
}
