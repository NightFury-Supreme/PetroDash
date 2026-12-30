'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { Plus, Eye, EyeOff, KeyRound, Copy, Trash2, Loader2, Database } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { useToast } from '@/components/ui/ToastProvider';
import { serverManageRequest } from '@/hooks/server/manage';
import type { ServerAccess, ServerDatabase, ServerManageMode } from '@/hooks/server/manage';
import { hasServerPermission } from './subuserPermissions';
import {
  DRAWER_FOOTER_SECONDARY_BTN,
  DRAWER_HEADER_ROW,
  DRAWER_INPUT,
  DRAWER_LABEL,
  DRAWER_PRIMARY_BTN,
  DRAWER_ROW_ITEM,
  DRAWER_ROW_LIST,
} from './drawerTableStyles';

interface ServerDatabasesTabProps {
  mode: ServerManageMode;
  serverId: string;
  access?: ServerAccess;
  actionsDisabled: boolean;
  limit: number;
  footerTarget?: HTMLElement | null;
}

export function ServerDatabasesTab({ mode, serverId, access, actionsDisabled, limit, footerTarget }: ServerDatabasesTabProps) {
  const canCreate = hasServerPermission(access, 'database.create');
  const canUpdate = hasServerPermission(access, 'database.update');
  const canDelete = hasServerPermission(access, 'database.delete');
  const canViewPassword = hasServerPermission(access, 'database.view_password');
  const t = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const { showError, showSuccess } = useToast();
  const dbNameId = useId();
  const dbRemoteId = useId();
  const [databases, setDatabases] = useState<ServerDatabase[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [dbName, setDbName] = useState('');
  const [remote, setRemote] = useState('');
  const [deleting, setDeleting] = useState<ServerDatabase | null>(null);
  const targetKey = `${mode}:${serverId}`;
  const [prevKey, setPrevKey] = useState(targetKey);
  if (prevKey !== targetKey) { setPrevKey(targetKey); setLoading(true); }

  const loadDatabases = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await serverManageRequest<{ data: ServerDatabase[] }>(mode, serverId, '/databases');
      setDatabases(res.data || []);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [mode, serverId, showError]);

  useEffect(() => {
    let active = true;
    serverManageRequest<{ data: ServerDatabase[] }>(mode, serverId, '/databases')
      .then((res) => { if (active) setDatabases(res.data || []); })
      .catch((err) => { if (active) showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, serverId, showError]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dbName.trim()) return;
    setBusy(true);
    try {
      await serverManageRequest(mode, serverId, '/databases', {
        method: 'POST',
        body: JSON.stringify({ database: dbName.trim(), remote: remote.trim() || '%' }),
      });
      showSuccess(t('databases.created'));
      setCreateOpen(false);
      setDbName('');
      setRemote('');
      await loadDatabases(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setBusy(false);
    }
  };

  const handleRotate = async (id: string) => {
    if (rotatingId) return;
    setRotatingId(id);
    try {
      await serverManageRequest(mode, serverId, `/databases/${encodeURIComponent(id)}/rotate-password`, { method: 'POST' });
      showSuccess(t('databases.rotated'));
      await loadDatabases(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setRotatingId(null);
    }
  };

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showSuccess(t('errors.copied'));
    } catch {
      showError(t('errors.copyFailed'));
    }
  };

  const limitReached = limit <= 0 || databases.length >= limit;

  const footerContent = (
    <div className="flex w-full items-center justify-between gap-3">
      <span className="font-mono text-xs text-fg-dim">
        {t('common.usage', { used: databases.length, limit })}
      </span>
      <button
        type="button"
        disabled={actionsDisabled || !canCreate || limitReached}
        title={limitReached ? t('common.limitReached') : undefined}
        onClick={() => setCreateOpen(true)}
        className={DRAWER_PRIMARY_BTN}
      >
        <Plus size={14} /> {t('databases.create')}
      </button>
    </div>
  );

  return (
    <div className="w-full font-sans">
      <div className={`${DRAWER_HEADER_ROW} sm:grid-cols-[minmax(0,1fr)_64px]`}>
        <span>{t('databases.nameLabel')}</span>
        <span className="text-end">{tCommon('action')}</span>
      </div>

      <div className={DRAWER_ROW_LIST}>
        {loading ? (
          <div className="py-16 flex justify-center text-fg-dim"><Loader2 size={20} className="animate-spin" /></div>
        ) : databases.length === 0 ? (
          <EmptyState icon={Database} title={t('databases.empty')} />
        ) : (
          databases.map((db) => {
            const shown = Boolean(visiblePasswords[db.id]);
            return (
              <div key={db.id}>
                <div className={`${DRAWER_ROW_ITEM} grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_64px] items-center`}>
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-medium text-foreground/85 truncate">{db.name}</div>
                    <div className="mt-0.5 text-[10px] text-fg-dim">{t('databases.connectionsFrom')}: {db.connectionsFrom}</div>
                  </div>
                  <div className="flex items-center justify-end gap-0.5">
                    <RowActionButton disabled={actionsDisabled || !canUpdate || rotatingId !== null} title={t('databases.rotate')} onClick={() => void handleRotate(db.id)}>
                      {rotatingId === db.id ? <Loader2 size={13} className="animate-spin" /> : <KeyRound size={13} />}
                    </RowActionButton>
                    <RowActionButton variant="danger" disabled={actionsDisabled || !canDelete} title={t('databases.delete')} onClick={() => setDeleting(db)}>
                      <Trash2 size={13} />
                    </RowActionButton>
                  </div>
                </div>
                <div className="divide-y divide-foreground/[0.04] px-2 pb-4">
                  <div className="grid grid-cols-[minmax(0,72px)_minmax(0,1fr)_auto] sm:grid-cols-[84px_minmax(0,1fr)_52px] items-center gap-2 sm:gap-3 py-2 text-xs">
                    <span className="truncate text-[9px] uppercase tracking-[0.13em] text-fg-dim">{t('databases.host')}</span>
                    <span dir="ltr" className="truncate font-mono text-[11px] text-fg-secondary">{db.host}:{db.port}</span>
                    <div className="flex justify-end">
                      <button type="button" aria-label={`${t('common.copy')} ${t('databases.host')}`} onClick={() => void copyText(`${db.host}:${db.port}`)} className="rounded p-1 text-fg-dim hover:bg-foreground/5 hover:text-foreground">
                        <Copy size={12} />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-[minmax(0,72px)_minmax(0,1fr)_auto] sm:grid-cols-[84px_minmax(0,1fr)_52px] items-center gap-2 sm:gap-3 py-2 text-xs">
                    <span className="truncate text-[9px] uppercase tracking-[0.13em] text-fg-dim">{t('databases.username')}</span>
                    <span dir="ltr" className="truncate font-mono text-[11px] text-fg-secondary">{db.username}</span>
                    <div className="flex justify-end">
                      <button type="button" aria-label={`${t('common.copy')} ${t('databases.username')}`} onClick={() => void copyText(db.username)} className="rounded p-1 text-fg-dim hover:bg-foreground/5 hover:text-foreground">
                        <Copy size={12} />
                      </button>
                    </div>
                  </div>
                  {canViewPassword && (
                    <div className="grid grid-cols-[minmax(0,72px)_minmax(0,1fr)_auto] sm:grid-cols-[84px_minmax(0,1fr)_52px] items-center gap-2 sm:gap-3 py-2 text-xs">
                      <span className="truncate text-[9px] uppercase tracking-[0.13em] text-fg-dim">{t('databases.password')}</span>
                      <span dir="ltr" className="truncate font-mono text-[11px] text-fg-secondary">{shown ? (db.password || '-') : '••••••••••••'}</span>
                      <div className="flex items-center justify-end gap-0.5">
                        <button type="button" aria-label={t('databases.password')} aria-pressed={shown} onClick={() => setVisiblePasswords((prev) => ({ ...prev, [db.id]: !shown }))} className="rounded p-1 text-fg-dim hover:bg-foreground/5 hover:text-foreground">
                          {shown ? <EyeOff size={12} /> : <Eye size={12} />}
                        </button>
                        {db.password && (
                          <button type="button" aria-label={`${t('common.copy')} ${t('databases.password')}`} onClick={() => void copyText(db.password || '')} className="rounded p-1 text-fg-dim hover:bg-foreground/5 hover:text-foreground">
                            <Copy size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <Drawer
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('databases.create')}
        subtitle={t('databases.createSubtitle')}
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={DRAWER_FOOTER_SECONDARY_BTN}>{t('common.cancel')}</button>
            <button type="submit" form="create-db-form" disabled={busy || !dbName.trim()} className={DRAWER_PRIMARY_BTN}>
              {busy && <Loader2 size={14} className="animate-spin shrink-0" />}
              {t('common.create')}
            </button>
          </div>
        }
      >
        <form id="create-db-form" onSubmit={handleCreate} className="space-y-5">
          <div>
            <label htmlFor={dbNameId} className={DRAWER_LABEL}>
              {t('databases.nameLabel')} <span className="text-[#FF5722]">*</span>
            </label>
            <input
              id={dbNameId}
              type="text"
              dir="ltr"
              value={dbName}
              placeholder={t('databases.namePlaceholder')}
              onChange={(e) => setDbName(e.target.value)}
              className={`${DRAWER_INPUT} font-mono`}
            />
            <p className="mt-1.5 text-[11px] text-fg-dim">{t('databases.nameHint')}</p>
          </div>
          <div>
            <label htmlFor={dbRemoteId} className={DRAWER_LABEL}>{t('databases.remoteLabel')}</label>
            <input
              id={dbRemoteId}
              type="text"
              dir="ltr"
              value={remote}
              placeholder={t('databases.remotePlaceholder')}
              onChange={(e) => setRemote(e.target.value)}
              className={`${DRAWER_INPUT} font-mono`}
            />
            <p className="mt-1.5 text-[11px] text-fg-dim">{t('databases.remoteHint')}</p>
          </div>
        </form>
      </Drawer>

      <DeleteDrawer
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await serverManageRequest(mode, serverId, `/databases/${encodeURIComponent(deleting.id)}`, { method: 'DELETE' });
          showSuccess(t('databases.deleted'));
          await loadDatabases(true);
        }}
        entityType={t('databases.deleteEntity')}
        entityName={deleting?.name || ''}
        warningPoints={[t('databases.warnDelete'), t('databases.warnCannotUndo')]}
      />

      {footerTarget ? createPortal(footerContent, footerTarget) : null}
    </div>
  );
}
