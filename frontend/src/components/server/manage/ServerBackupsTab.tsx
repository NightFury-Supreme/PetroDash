'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFormatter, useTranslations } from 'next-intl';
import { openSafeExternalUrl } from '@/utils/safeUrl';
import { Plus, Lock, Unlock, Download, RotateCcw, Trash2, Loader2, Archive } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/ToastProvider';
import { formatBytes, serverManageRequest } from '@/hooks/server/manage';
import type { ServerAccess, ServerBackup, ServerManageMode } from '@/hooks/server/manage';
import { hasServerPermission } from './subuserPermissions';
import {
  DRAWER_FOOTER_SECONDARY_BTN,
  DRAWER_HEADER_ROW,
  DRAWER_INPUT,
  DRAWER_LABEL,
  DRAWER_PRIMARY_BTN,
  DRAWER_ROW_ITEM,
  DRAWER_ROW_LIST,
  DRAWER_TEXTAREA,
} from './drawerTableStyles';

interface ServerBackupsTabProps {
  mode: ServerManageMode;
  serverId: string;
  access?: ServerAccess;
  actionsDisabled: boolean;
  limit: number;
  footerTarget?: HTMLElement | null;
}

export function ServerBackupsTab({ mode, serverId, access, actionsDisabled, limit, footerTarget }: ServerBackupsTabProps) {
  const canCreate = hasServerPermission(access, 'backup.create');
  const canDownload = hasServerPermission(access, 'backup.download');
  const canRestore = hasServerPermission(access, 'backup.restore');
  const canDelete = hasServerPermission(access, 'backup.delete');
  const t = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const { showError, showSuccess } = useToast();
  const backupNameId = useId();
  const backupIgnoredId = useId();
  const [backups, setBackups] = useState<ServerBackup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [ignored, setIgnored] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [restoring, setRestoring] = useState<ServerBackup | null>(null);
  const [truncate, setTruncate] = useState(false);
  const [deleting, setDeleting] = useState<ServerBackup | null>(null);
  const targetKey = `${mode}:${serverId}`;
  const [prevKey, setPrevKey] = useState(targetKey);
  if (prevKey !== targetKey) { setPrevKey(targetKey); setLoading(true); }

  const loadBackups = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await serverManageRequest<{ data: ServerBackup[] }>(mode, serverId, '/backups');
      setBackups(res.data || []);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [mode, serverId, showError]);

  useEffect(() => {
    let active = true;
    serverManageRequest<{ data: ServerBackup[] }>(mode, serverId, '/backups')
      .then((res) => { if (active) setBackups(res.data || []); })
      .catch((err) => { if (active) showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, serverId, showError]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await serverManageRequest(mode, serverId, '/backups', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim() || undefined, ignored: ignored.trim() || undefined, isLocked }),
      });
      showSuccess(t('backups.created'));
      setCreateOpen(false);
      setName('');
      setIgnored('');
      setIsLocked(false);
      await loadBackups(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (uuid: string) => {
    try {
      const res = await serverManageRequest<{ url: string }>(mode, serverId, `/backups/${encodeURIComponent(uuid)}/download`);
      if (res.url) openSafeExternalUrl(res.url);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    }
  };

  const handleToggleLock = async (uuid: string) => {
    try {
      await serverManageRequest(mode, serverId, `/backups/${encodeURIComponent(uuid)}/lock`, { method: 'POST' });
      await loadBackups(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    }
  };

  const handleRestore = async () => {
    if (!restoring) return;
    setBusy(true);
    try {
      await serverManageRequest(mode, serverId, `/backups/${encodeURIComponent(restoring.uuid)}/restore`, {
        method: 'POST',
        body: JSON.stringify({ truncate }),
      });
      showSuccess(t('backups.restoreStarted'));
      setRestoring(null);
      setTruncate(false);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setBusy(false);
    }
  };

  const limitReached = limit <= 0 || backups.length >= limit;

  const footerContent = (
    <div className="flex w-full items-center justify-between gap-3">
      <span className="font-mono text-xs text-fg-dim">
        {t('common.usage', { used: backups.length, limit })}
      </span>
      <button type="button" disabled={actionsDisabled || !canCreate || limitReached} title={limitReached ? t('common.limitReached') : undefined} onClick={() => setCreateOpen(true)} className={DRAWER_PRIMARY_BTN}><Plus size={14} /> {t('backups.create')}</button>
    </div>
  );

  return (
    <div className="w-full font-sans">
      <div className={`${DRAWER_HEADER_ROW} sm:grid-cols-[minmax(0,1fr)_64px_82px_112px]`}>
        <span>{t('backups.nameLabel')}</span>
        <span>{t('files.colSize')}</span>
        <span>{tCommon('status')}</span>
        <span className="text-end">{tCommon('action')}</span>
      </div>

      <div className={DRAWER_ROW_LIST}>
        {loading ? (
          <div className="py-16 flex justify-center text-fg-dim"><Loader2 size={20} className="animate-spin" /></div>
        ) : backups.length === 0 ? (
          <EmptyState icon={Archive} title={t('backups.empty')} />
        ) : (
          backups.map((b) => (
            <div key={b.uuid} className={`${DRAWER_ROW_ITEM} grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_64px_82px_112px] items-center`}>
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="truncate font-mono text-xs font-medium text-foreground/85">{b.name || b.uuid}</span>
                  {b.isLocked && <Lock size={11} className="shrink-0 text-amber-500" />}
                </div>
                <div className="truncate text-[10px] text-fg-dim">
                  {b.createdAt ? format.dateTime(new Date(b.createdAt), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-'}
                </div>
                <div className="flex items-center gap-2 pt-0.5 sm:hidden">
                  <span className="font-mono text-[11px] text-fg-secondary">{formatBytes(b.bytes)}</span>
                  <StatusIndicator
                    status={b.isSuccessful ? 'completed' : 'pending'}
                    label={b.isSuccessful ? t('backups.statusDone') : t('backups.statusPending')}
                    size="sm"
                  />
                </div>
              </div>
              <div className="hidden sm:block font-mono text-[11px] text-fg-secondary">{formatBytes(b.bytes)}</div>
              <div className="hidden sm:block">
                <StatusIndicator
                  status={b.isSuccessful ? 'completed' : 'pending'}
                  label={b.isSuccessful ? t('backups.statusDone') : t('backups.statusPending')}
                  size="sm"
                />
              </div>
              <div className="flex items-center justify-end gap-0.5">
                <RowActionButton disabled={actionsDisabled || !canCreate} title={b.isLocked ? t('backups.unlock') : t('backups.lock')} onClick={() => void handleToggleLock(b.uuid)}>{b.isLocked ? <Unlock size={13} /> : <Lock size={13} />}</RowActionButton>
                <RowActionButton disabled={!b.isSuccessful || !canDownload} title={t('backups.download')} onClick={() => void handleDownload(b.uuid)}><Download size={13} /></RowActionButton>
                <RowActionButton disabled={actionsDisabled || !canRestore || !b.isSuccessful} title={t('backups.restore')} onClick={() => setRestoring(b)}><RotateCcw size={13} /></RowActionButton>
                <RowActionButton variant="danger" disabled={actionsDisabled || !canDelete || b.isLocked} title={t('backups.delete')} onClick={() => setDeleting(b)}><Trash2 size={13} /></RowActionButton>
              </div>
            </div>
          ))
        )}
      </div>

      <Drawer
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('backups.create')}
        subtitle={t('backups.createSubtitle')}
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={DRAWER_FOOTER_SECONDARY_BTN}>{t('common.cancel')}</button>
            <button type="submit" form="create-backup-form" disabled={busy} className={DRAWER_PRIMARY_BTN}>
              {busy && <Loader2 size={14} className="animate-spin shrink-0" />}
              {t('common.create')}
            </button>
          </div>
        }
      >
        <form id="create-backup-form" onSubmit={handleCreate} className="space-y-5">
          <div>
            <label htmlFor={backupNameId} className={DRAWER_LABEL}>{t('backups.nameLabel')}</label>
            <input
              id={backupNameId}
              type="text"
              value={name}
              placeholder={t('backups.namePlaceholder')}
              onChange={(e) => setName(e.target.value)}
              className={DRAWER_INPUT}
            />
            <p className="mt-1.5 text-[11px] text-fg-dim">{t('backups.nameHint')}</p>
          </div>
          <div>
            <label htmlFor={backupIgnoredId} className={DRAWER_LABEL}>{t('backups.ignoredLabel')}</label>
            <textarea
              id={backupIgnoredId}
              rows={4}
              dir="ltr"
              value={ignored}
              placeholder={t('backups.ignoredPlaceholder')}
              onChange={(e) => setIgnored(e.target.value)}
              className={`${DRAWER_TEXTAREA} font-mono`}
            />
            <p className="mt-1.5 text-[11px] text-fg-dim">{t('backups.ignoredHint')}</p>
          </div>
          <div className="border-t border-foreground/[0.06] pt-2">
            <ToggleSwitch
              label={t('backups.lockOnCreate')}
              checked={isLocked}
              onChange={setIsLocked}
            />
          </div>
        </form>
      </Drawer>

      <Drawer
        isOpen={Boolean(restoring)}
        onClose={() => { setRestoring(null); setTruncate(false); }}
        title={t('backups.restoreTitle')}
        subtitle={restoring?.name || restoring?.uuid}
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={() => { setRestoring(null); setTruncate(false); }} className={DRAWER_FOOTER_SECONDARY_BTN}>{t('common.cancel')}</button>
            <button type="button" disabled={busy} onClick={() => void handleRestore()} className={DRAWER_PRIMARY_BTN}>
              {t('backups.restoreConfirm')}
            </button>
          </div>
        }
      >
        <ToggleSwitch
          label={t('backups.truncateLabel')}
          checked={truncate}
          onChange={setTruncate}
        />
      </Drawer>

      <DeleteDrawer
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await serverManageRequest(mode, serverId, `/backups/${encodeURIComponent(deleting.uuid)}`, { method: 'DELETE' });
          showSuccess(t('backups.deleted'));
          await loadBackups(true);
        }}
        entityType={t('backups.deleteEntity')}
        entityName={deleting?.name || deleting?.uuid || ''}
        warningPoints={[t('backups.warnDelete'), t('backups.warnCannotUndo')]}
      />

      {footerTarget ? createPortal(footerContent, footerTarget) : null}
    </div>
  );
}
