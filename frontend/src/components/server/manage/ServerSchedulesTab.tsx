'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFormatter, useTranslations } from 'next-intl';
import { Plus, Play, Edit2, Trash2, Loader2, CalendarClock } from 'lucide-react';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { useToast } from '@/components/ui/ToastProvider';
import { serverManageRequest } from '@/hooks/server/manage';
import type { ServerAccess, ServerManageMode, ServerSchedule, ServerScheduleTask } from '@/hooks/server/manage';
import { hasServerPermission } from './subuserPermissions';
import { ScheduleFormDrawer, TaskFormDrawer, ScheduleFormValues, TaskFormValues } from './ServerScheduleDrawers';
import {
  DRAWER_HEADER_ROW,
  DRAWER_PRIMARY_BTN,
  DRAWER_ROW_ITEM,
  DRAWER_ROW_LIST,
} from './drawerTableStyles';

interface ServerSchedulesTabProps {
  mode: ServerManageMode;
  serverId: string;
  access?: ServerAccess;
  actionsDisabled: boolean;
  footerTarget?: HTMLElement | null;
}

export function ServerSchedulesTab({ mode, serverId, access, actionsDisabled, footerTarget }: ServerSchedulesTabProps) {
  const canCreate = hasServerPermission(access, 'schedule.create');
  const canUpdate = hasServerPermission(access, 'schedule.update');
  const canDelete = hasServerPermission(access, 'schedule.delete');
  const t = useTranslations('ServerManage');
  const format = useFormatter();
  const tCommon = useTranslations('Common');
  const { showError, showSuccess } = useToast();
  const [schedules, setSchedules] = useState<ServerSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [scheduleDrawer, setScheduleDrawer] = useState<{ open: boolean; editing: ServerSchedule | null }>({ open: false, editing: null });
  const [taskDrawer, setTaskDrawer] = useState<{ scheduleId: number; editing: ServerScheduleTask | null } | null>(null);
  const [deleting, setDeleting] = useState<ServerSchedule | null>(null);
  const targetKey = `${mode}:${serverId}`;
  const [prevKey, setPrevKey] = useState(targetKey);
  if (prevKey !== targetKey) { setPrevKey(targetKey); setLoading(true); }

  const loadSchedules = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await serverManageRequest<{ data: ServerSchedule[] }>(mode, serverId, '/schedules');
      setSchedules(res.data || []);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [mode, serverId, showError]);

  useEffect(() => {
    let active = true;
    serverManageRequest<{ data: ServerSchedule[] }>(mode, serverId, '/schedules')
      .then((res) => { if (active) setSchedules(res.data || []); })
      .catch((err) => { if (active) showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, serverId, showError]);

  const handleSaveSchedule = async (values: ScheduleFormValues) => {
    setBusy(true);
    try {
      const path = scheduleDrawer.editing ? `/schedules/${scheduleDrawer.editing.id}` : '/schedules';
      await serverManageRequest(mode, serverId, path, { method: 'POST', body: JSON.stringify(values) });
      showSuccess(t('schedules.saved'));
      setScheduleDrawer({ open: false, editing: null });
      await loadSchedules(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTask = async (values: TaskFormValues) => {
    if (!taskDrawer) return;
    setBusy(true);
    try {
      const path = taskDrawer.editing
        ? `/schedules/${taskDrawer.scheduleId}/tasks/${taskDrawer.editing.id}`
        : `/schedules/${taskDrawer.scheduleId}/tasks`;
      await serverManageRequest(mode, serverId, path, { method: 'POST', body: JSON.stringify(values) });
      showSuccess(t('schedules.taskSaved'));
      setTaskDrawer(null);
      await loadSchedules(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setBusy(false);
    }
  };

  const handleExecute = async (id: number) => {
    try {
      await serverManageRequest(mode, serverId, `/schedules/${id}/execute`, { method: 'POST' });
      showSuccess(t('schedules.executed'));
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    }
  };

  const handleDeleteTask = async (scheduleId: number, taskId: number) => {
    try {
      await serverManageRequest(mode, serverId, `/schedules/${scheduleId}/tasks/${taskId}`, { method: 'DELETE' });
      showSuccess(t('schedules.taskDeleted'));
      await loadSchedules(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    }
  };

  const footerContent = (
    <div className="flex w-full items-center justify-end gap-2">
      <button type="button" disabled={actionsDisabled || !canCreate} onClick={() => setScheduleDrawer({ open: true, editing: null })} className={DRAWER_PRIMARY_BTN}>
        <Plus size={14} /> {t('schedules.create')}
      </button>
    </div>
  );

  return (
    <div className="w-full font-sans">
      <div className={`${DRAWER_HEADER_ROW} sm:grid-cols-[minmax(0,1fr)_96px_64px_112px]`}>
        <span>{t('schedules.title')}</span>
        <span>{t('schedules.colCron')}</span>
        <span>{tCommon('status')}</span>
        <span className="text-end">{tCommon('action')}</span>
      </div>

      <div className={DRAWER_ROW_LIST}>
        {loading ? (
          <div className="py-16 flex justify-center text-fg-dim"><Loader2 size={20} className="animate-spin" /></div>
        ) : schedules.length === 0 ? (
          <EmptyState icon={CalendarClock} title={t('schedules.empty')} />
        ) : (
          schedules.map((s) => {
            const cronExpr = `${s.cron.minute} ${s.cron.hour} ${s.cron.dayOfMonth} ${s.cron.month} ${s.cron.dayOfWeek}`;
            return (
              <React.Fragment key={s.id}>
                <div className={`${DRAWER_ROW_ITEM} grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_96px_64px_112px] items-center`}>
                  <div className="min-w-0 space-y-0.5">
                    <div className="truncate text-xs font-medium text-foreground/85">{s.name}</div>
                    <div className="truncate text-[10px] text-fg-dim">
                      {t('schedules.tasksCount', { count: s.tasks.length })} · {s.nextRunAt ? format.dateTime(new Date(s.nextRunAt), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : t('schedules.never')}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 sm:hidden">
                      <span dir="ltr" className="font-mono text-[11px] text-fg-dim">{cronExpr}</span>
                      <StatusIndicator status={s.isActive ? 'active' : 'inactive'} label={s.isActive ? t('schedules.active') : t('schedules.inactive')} size="sm" />
                    </div>
                  </div>
                  <div dir="ltr" className="hidden sm:block truncate font-mono text-[11px] text-fg-secondary">{cronExpr}</div>
                  <div className="hidden sm:block">
                    <StatusIndicator status={s.isActive ? 'active' : 'inactive'} label={s.isActive ? t('schedules.active') : t('schedules.inactive')} size="sm" />
                  </div>
                  <div className="flex items-center justify-end gap-0.5">
                    <RowActionButton disabled={actionsDisabled || !canUpdate} title={t('schedules.runNow')} onClick={() => void handleExecute(s.id)}><Play size={13} /></RowActionButton>
                    <RowActionButton disabled={actionsDisabled || !canUpdate} title={t('schedules.addTask')} onClick={() => setTaskDrawer({ scheduleId: s.id, editing: null })}><Plus size={13} /></RowActionButton>
                    <RowActionButton disabled={actionsDisabled || !canUpdate} title={t('schedules.edit')} onClick={() => setScheduleDrawer({ open: true, editing: s })}><Edit2 size={13} /></RowActionButton>
                    <RowActionButton variant="danger" disabled={actionsDisabled || !canDelete} title={tCommon('delete')} onClick={() => setDeleting(s)}><Trash2 size={13} /></RowActionButton>
                  </div>
                </div>
                {s.tasks.length > 0 && (
                  <div className="divide-y divide-foreground/[0.04] ps-5 pe-2 pb-3">
                    {s.tasks.map((task) => (
                      <div key={task.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:grid-cols-[72px_minmax(0,1fr)_44px_60px] items-center gap-2 py-2 text-xs">
                        <span className="font-mono text-[10px] uppercase text-[#FF5722]">{task.action}</span>
                        <span dir="ltr" className="truncate font-mono text-[11px] text-fg-secondary">{task.payload || '-'}</span>
                        <span className="text-end font-mono text-[10px] text-fg-dim">+{task.timeOffset}s</span>
                        <div className="flex items-center justify-end gap-0.5">
                          <RowActionButton disabled={actionsDisabled || !canUpdate} title={t('schedules.editTask')} onClick={() => setTaskDrawer({ scheduleId: s.id, editing: task })}><Edit2 size={12} /></RowActionButton>
                          <RowActionButton variant="danger" disabled={actionsDisabled || !canUpdate} title={tCommon('delete')} onClick={() => void handleDeleteTask(s.id, task.id)}><Trash2 size={12} /></RowActionButton>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </React.Fragment>
            );
          })
        )}
      </div>

      <ScheduleFormDrawer
        isOpen={scheduleDrawer.open}
        editing={scheduleDrawer.editing}
        busy={busy}
        onClose={() => setScheduleDrawer({ open: false, editing: null })}
        onSubmit={handleSaveSchedule}
      />

      <TaskFormDrawer
        isOpen={Boolean(taskDrawer)}
        editing={taskDrawer?.editing || null}
        busy={busy}
        onClose={() => setTaskDrawer(null)}
        onSubmit={handleSaveTask}
      />

      <DeleteDrawer
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await serverManageRequest(mode, serverId, `/schedules/${deleting.id}`, { method: 'DELETE' });
          showSuccess(t('schedules.deleted'));
          await loadSchedules(true);
        }}
        entityType={t('schedules.deleteEntity')}
        entityName={deleting?.name || ''}
        warningPoints={[t('schedules.warnDelete'), t('schedules.warnCannotUndo')]}
      />

      {footerTarget ? createPortal(footerContent, footerTarget) : null}
    </div>
  );
}
