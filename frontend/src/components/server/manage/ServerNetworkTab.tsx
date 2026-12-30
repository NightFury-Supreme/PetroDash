'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { Plus, Star, Trash2, Edit2, Copy, Loader2, Network } from 'lucide-react';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { useToast } from '@/components/ui/ToastProvider';
import { serverManageRequest } from '@/hooks/server/manage';
import type { ServerAccess, ServerAllocation, ServerManageMode } from '@/hooks/server/manage';
import { hasServerPermission } from './subuserPermissions';
import {
  DRAWER_ACTION_BTN,
  DRAWER_HEADER_ROW,
  DRAWER_INPUT,
  DRAWER_PRIMARY_BTN,
  DRAWER_ROW_ITEM,
  DRAWER_ROW_LIST,
  DRAWER_SECONDARY_BTN,
} from './drawerTableStyles';

const MAX_NOTE_LENGTH = 256;

interface ServerNetworkTabProps {
  mode: ServerManageMode;
  serverId: string;
  access?: ServerAccess;
  actionsDisabled: boolean;
  limit: number;
  footerTarget?: HTMLElement | null;
}

export function ServerNetworkTab({ mode, serverId, access, actionsDisabled, limit, footerTarget }: ServerNetworkTabProps) {
  const canCreate = hasServerPermission(access, 'allocation.create');
  const canUpdate = hasServerPermission(access, 'allocation.update');
  const canDelete = hasServerPermission(access, 'allocation.delete');
  const t = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const { showError, showSuccess } = useToast();
  const [allocations, setAllocations] = useState<ServerAllocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [settingPrimaryId, setSettingPrimaryId] = useState<number | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [deleting, setDeleting] = useState<ServerAllocation | null>(null);
  const targetKey = `${mode}:${serverId}`;
  const [prevKey, setPrevKey] = useState(targetKey);
  if (prevKey !== targetKey) { setPrevKey(targetKey); setLoading(true); }

  const loadAllocations = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await serverManageRequest<{ data: ServerAllocation[] }>(mode, serverId, '/network/allocations');
      setAllocations(res.data || []);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [mode, serverId, showError]);

  useEffect(() => {
    let active = true;
    serverManageRequest<{ data: ServerAllocation[] }>(mode, serverId, '/network/allocations')
      .then((res) => { if (active) setAllocations(res.data || []); })
      .catch((err) => { if (active) showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, serverId, showError]);

  const startEdit = (allocation: ServerAllocation) => {
    setEditingId(allocation.id);
    setNoteDraft(allocation.notes || '');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setNoteDraft('');
  };

  const handleAssign = async () => {
    setBusy(true);
    try {
      await serverManageRequest(mode, serverId, '/network/allocations', { method: 'POST' });
      showSuccess(t('network.assigned'));
      await loadAllocations(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setBusy(false);
    }
  };

  const handleSetPrimary = async (id: number) => {
    setSettingPrimaryId(id);
    try {
      await serverManageRequest(mode, serverId, `/network/allocations/${id}/primary`, { method: 'POST' });
      showSuccess(t('network.primarySet'));
      await loadAllocations(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setSettingPrimaryId(null);
    }
  };

  const handleSaveNote = async (e: React.FormEvent, id: number) => {
    e.preventDefault();
    const trimmed = noteDraft.trim();
    if (!trimmed) return;
    setSavingNote(true);
    try {
      await serverManageRequest(mode, serverId, `/network/allocations/${id}`, {
        method: 'POST',
        body: JSON.stringify({ notes: trimmed }),
      });
      showSuccess(t('network.noteSaved'));
      cancelEdit();
      await loadAllocations(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setSavingNote(false);
    }
  };

  const copyAddr = async (a: ServerAllocation) => {
    try {
      await navigator.clipboard.writeText(`${a.ipAlias || a.ip}:${a.port}`);
      showSuccess(t('errors.copied'));
    } catch {
      showError(t('errors.copyFailed'));
    }
  };

  const formatAddr = (a: ServerAllocation) => `${a.ipAlias || a.ip}:${a.port}`;

  const limitReached = limit <= 0 || allocations.length >= limit;

  const footerContent = (
    <div className="flex w-full items-center justify-between gap-3">
      <span className="font-mono text-xs text-fg-dim">
        {t('common.usage', { used: allocations.length, limit })}
      </span>
      <button
        type="button"
        disabled={actionsDisabled || !canCreate || busy || limitReached}
        title={limitReached ? t('common.limitReached') : undefined}
        onClick={() => void handleAssign()}
        className={DRAWER_PRIMARY_BTN}
      >
        <Plus size={14} /> {t('network.assign')}
      </button>
    </div>
  );

  return (
    <div className="w-full font-sans">
      <div className={`${DRAWER_HEADER_ROW} sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_96px]`}>
        <span>{t('network.colAddress')}</span>
        <span>{tCommon('description')}</span>
        <span className="text-end">{tCommon('action')}</span>
      </div>

      <div className={DRAWER_ROW_LIST}>
        {loading ? (
          <div className="py-16 flex justify-center text-fg-dim"><Loader2 size={20} className="animate-spin" /></div>
        ) : allocations.length === 0 ? (
          <EmptyState icon={Network} title={t('network.empty')} />
        ) : (
          allocations.map((a) => {
            const isEditing = editingId === a.id;
            return isEditing ? (
              <form
                key={a.id}
                onSubmit={(e) => void handleSaveNote(e, a.id)}
                className="flex items-center gap-2 px-2 py-4 transition hover:bg-foreground/[0.015]"
              >
                <span dir="ltr" className="hidden max-w-[132px] shrink-0 truncate font-mono text-xs text-fg-dim sm:inline">
                  {formatAddr(a)}
                </span>
                <div className="relative min-w-0 flex-1">
                  <input
                    type="text"
                    value={noteDraft}
                    maxLength={MAX_NOTE_LENGTH}
                    autoFocus
                    disabled={savingNote}
                    placeholder={t('network.notesPlaceholder')}
                    aria-label={t('network.notesPlaceholder')}
                    onChange={(e) => setNoteDraft(e.target.value.slice(0, MAX_NOTE_LENGTH))}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        cancelEdit();
                      }
                    }}
                    className={`${DRAWER_INPUT} pe-14`}
                  />
                  <span className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] text-fg-dim">
                    {noteDraft.length}/{MAX_NOTE_LENGTH}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={savingNote || !noteDraft.trim()}
                  className={DRAWER_ACTION_BTN}
                >
                  {savingNote && <Loader2 size={12} className="animate-spin" />}
                  {t('common.save')}
                </button>
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={cancelEdit}
                  className={DRAWER_SECONDARY_BTN}
                >
                  {t('common.cancel')}
                </button>
              </form>
            ) : (
              <div key={a.id} className={`${DRAWER_ROW_ITEM} grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_96px] items-center`}>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <button type="button" dir="ltr" onClick={() => void copyAddr(a)} className="flex min-w-0 items-center gap-1.5 font-mono text-xs font-medium text-foreground/85 hover:text-foreground">
                      <span className="truncate">{formatAddr(a)}</span>
                      <Copy size={11} className="shrink-0 text-fg-dim" />
                    </button>
                    {a.isDefault && (
                      <StatusIndicator status="active" label={t('network.primary')} size="sm" className="shrink-0" />
                    )}
                  </div>
                  <p className="truncate text-[11px] text-fg-dim sm:hidden">{a.notes || '-'}</p>
                </div>
                <div className={`hidden min-w-0 truncate text-xs sm:block ${a.notes ? 'text-fg-secondary' : 'text-fg-dim'}`}>
                  {a.notes || '-'}
                </div>
                <div className="flex items-center justify-end gap-0.5">
                  {a.isDefault ? (
                    <span
                      title={t('network.primary')}
                      className="inline-flex items-center justify-center rounded-md p-1.5 text-status-success"
                    >
                      <Star size={13} fill="currentColor" />
                    </span>
                  ) : (
                    <RowActionButton
                      disabled={actionsDisabled || !canUpdate || settingPrimaryId !== null}
                      title={t('network.setPrimary')}
                      onClick={() => void handleSetPrimary(a.id)}
                      className="hover:bg-amber-500/10 hover:text-amber-500"
                    >
                      {settingPrimaryId === a.id ? <Loader2 size={13} className="animate-spin" /> : <Star size={13} />}
                    </RowActionButton>
                  )}
                  <RowActionButton disabled={actionsDisabled || !canUpdate} title={tCommon('edit')} onClick={() => startEdit(a)}>
                    <Edit2 size={13} />
                  </RowActionButton>
                  {!a.isDefault && (
                    <RowActionButton variant="danger" disabled={actionsDisabled || !canDelete} title={t('network.delete')} onClick={() => setDeleting(a)}>
                      <Trash2 size={13} />
                    </RowActionButton>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <DeleteDrawer
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await serverManageRequest(mode, serverId, `/network/allocations/${deleting.id}`, { method: 'DELETE' });
          showSuccess(t('network.deleted'));
          await loadAllocations(true);
        }}
        entityType={t('network.deleteEntity')}
        entityName={deleting ? formatAddr(deleting) : ''}
        warningPoints={[t('network.warnDelete'), t('network.warnCannotUndo')]}
      />

      {footerTarget ? createPortal(footerContent, footerTarget) : null}
    </div>
  );
}
