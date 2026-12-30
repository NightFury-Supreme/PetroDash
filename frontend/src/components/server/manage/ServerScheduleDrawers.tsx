'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import type { ServerSchedule, ServerScheduleTask } from '@/hooks/server/manage';
import {
  DRAWER_FOOTER_SECONDARY_BTN,
  DRAWER_INPUT,
  DRAWER_LABEL,
  DRAWER_PRIMARY_BTN,
  DRAWER_SELECT_BTN,
} from './drawerTableStyles';

const CRON_CHEATSHEET = [
  { key: 'every5Min', expr: ['*/5', '*', '*', '*', '*'] },
  { key: 'everyHour', expr: ['0', '*', '*', '*', '*'] },
  { key: 'every6Hours', expr: ['0', '*/6', '*', '*', '*'] },
  { key: 'dailyMidnight', expr: ['0', '0', '*', '*', '*'] },
  { key: 'weeklySunday', expr: ['0', '0', '*', '*', '0'] },
  { key: 'monthlyFirst', expr: ['0', '0', '1', '*', '*'] },
] as const;

export interface ScheduleFormValues {
  name: string;
  minute: string;
  hour: string;
  dayOfMonth: string;
  month: string;
  dayOfWeek: string;
  onlyWhenOnline: boolean;
  isActive: boolean;
}

export interface TaskFormValues {
  action: 'command' | 'power' | 'backup';
  payload: string;
  timeOffset: number;
  continueOnFailure: boolean;
}

interface ScheduleDrawerProps {
  isOpen: boolean;
  editing: ServerSchedule | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: ScheduleFormValues) => Promise<void>;
}

function toScheduleForm(editing: ServerSchedule | null): ScheduleFormValues {
  if (editing) {
    return {
      name: editing.name,
      minute: editing.cron.minute,
      hour: editing.cron.hour,
      dayOfMonth: editing.cron.dayOfMonth,
      month: editing.cron.month,
      dayOfWeek: editing.cron.dayOfWeek,
      onlyWhenOnline: editing.onlyWhenOnline,
      isActive: editing.isActive,
    };
  }
  return { name: '', minute: '0', hour: '*', dayOfMonth: '*', month: '*', dayOfWeek: '*', onlyWhenOnline: false, isActive: true };
}

function toTaskForm(editing: ServerScheduleTask | null): TaskFormValues {
  if (editing) {
    return {
      action: editing.action,
      payload: editing.payload,
      timeOffset: editing.timeOffset,
      continueOnFailure: editing.continueOnFailure,
    };
  }
  return { action: 'command', payload: '', timeOffset: 0, continueOnFailure: false };
}

export function ScheduleFormDrawer({ isOpen, editing, busy, onClose, onSubmit }: ScheduleDrawerProps) {
  const t = useTranslations('ServerManage');
  const formIdPrefix = useId();
  const [showCheatsheet, setShowCheatsheet] = useState(false);
  const [form, setForm] = useState<ScheduleFormValues>(() => toScheduleForm(editing));
  const [prevSource, setPrevSource] = useState({ editing, isOpen });

  if (prevSource.editing !== editing || prevSource.isOpen !== isOpen) {
    setPrevSource({ editing, isOpen });
    setForm(toScheduleForm(editing));
  }

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={editing ? t('schedules.edit') : t('schedules.create')}
      subtitle={t('schedules.formSubtitle')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={DRAWER_FOOTER_SECONDARY_BTN}>{t('common.cancel')}</button>
          <button type="submit" form="schedule-form" disabled={busy || !form.name.trim()} className={DRAWER_PRIMARY_BTN}>
            {busy && <Loader2 size={14} className="animate-spin shrink-0" />}
            {t('common.save')}
          </button>
        </div>
      }
    >
      <form id="schedule-form" onSubmit={(e) => { e.preventDefault(); void onSubmit(form); }} className="space-y-5">
        <div>
          <label htmlFor={`${formIdPrefix}-name`} className={DRAWER_LABEL}>
            {t('schedules.nameLabel')} <span className="text-[#FF5722]">*</span>
          </label>
          <input
            id={`${formIdPrefix}-name`}
            type="text"
            value={form.name}
            placeholder={t('schedules.namePlaceholder')}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={DRAWER_INPUT}
          />
          <p className="mt-1.5 text-[11px] text-fg-dim">{t('schedules.nameHint')}</p>
        </div>
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {(['minute', 'hour', 'dayOfMonth', 'month', 'dayOfWeek'] as const).map((field) => (
              <div key={field}>
                <label htmlFor={`${formIdPrefix}-${field}`} className={DRAWER_LABEL}>{t(`schedules.${field}`)}</label>
                <input
                  id={`${formIdPrefix}-${field}`}
                  type="text"
                  dir="ltr"
                  value={form[field]}
                  onChange={(e) => setForm({ ...form, [field]: e.target.value.replace(/[^0-9*/,\-]/g, '') })}
                  className={`${DRAWER_INPUT} px-2.5 text-center font-mono`}
                />
              </div>
            ))}
          </div>
          <p className="text-[11px] text-fg-dim">{t('schedules.cronHint')}</p>
        </div>
        <div className="space-y-1 border-t border-foreground/[0.06] pt-2">
          <ToggleSwitch
            label={t('schedules.showCheatsheet')}
            description={t('schedules.showCheatsheetDesc')}
            checked={showCheatsheet}
            onChange={setShowCheatsheet}
          />
          {showCheatsheet && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pb-2">
              {CRON_CHEATSHEET.map(({ key, expr }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      minute: expr[0],
                      hour: expr[1],
                      dayOfMonth: expr[2],
                      month: expr[3],
                      dayOfWeek: expr[4],
                    })
                  }
                  className="flex items-center justify-between gap-2 rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-3 py-2 text-start text-[11px] transition-colors hover:border-[#FF5722]/40 hover:bg-foreground/[0.05]"
                >
                  <span className="text-fg-secondary">{t(`schedules.presets.${key}`)}</span>
                  <span dir="ltr" className="font-mono text-[10px] text-fg-dim">{expr.join(' ')}</span>
                </button>
              ))}
            </div>
          )}
          <ToggleSwitch
            label={t('schedules.onlyWhenOnline')}
            description={t('schedules.onlyWhenOnlineDesc')}
            checked={form.onlyWhenOnline}
            onChange={(onlyWhenOnline) => setForm({ ...form, onlyWhenOnline })}
          />
          <ToggleSwitch
            label={t('schedules.isActive')}
            description={t('schedules.isActiveDesc')}
            checked={form.isActive}
            onChange={(isActive) => setForm({ ...form, isActive })}
          />
        </div>
      </form>
    </Drawer>
  );
}

interface TaskDrawerProps {
  isOpen: boolean;
  editing: ServerScheduleTask | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: TaskFormValues) => Promise<void>;
}

export function TaskFormDrawer({ isOpen, editing, busy, onClose, onSubmit }: TaskDrawerProps) {
  const t = useTranslations('ServerManage');
  const taskIdPrefix = useId();
  const [form, setForm] = useState<TaskFormValues>(() => toTaskForm(editing));
  const [prevSource, setPrevSource] = useState({ editing, isOpen });

  if (prevSource.editing !== editing || prevSource.isOpen !== isOpen) {
    setPrevSource({ editing, isOpen });
    setForm(toTaskForm(editing));
  }

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={editing ? t('schedules.editTask') : t('schedules.addTask')}
      subtitle={t('schedules.taskSubtitle')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={DRAWER_FOOTER_SECONDARY_BTN}>{t('common.cancel')}</button>
          <button type="submit" form="task-form" disabled={busy} className={DRAWER_PRIMARY_BTN}>
            {busy && <Loader2 size={14} className="animate-spin shrink-0" />}
            {t('common.save')}
          </button>
        </div>
      }
    >
      <form id="task-form" onSubmit={(e) => { e.preventDefault(); void onSubmit(form); }} className="space-y-4">
        <div>
          <span className={DRAWER_LABEL}>{t('schedules.taskAction')}</span>
          <SelectDropdown
            value={form.action}
            className="w-full"
            buttonClassName={DRAWER_SELECT_BTN}
            options={[
              { value: 'command', label: t('schedules.taskCommand') },
              { value: 'power', label: t('schedules.taskPower') },
              { value: 'backup', label: t('schedules.taskBackup') },
            ]}
            onChange={(action) => setForm({ ...form, action })}
          />
        </div>
        <div>
          <label htmlFor={`${taskIdPrefix}-payload`} className={DRAWER_LABEL}>{t('schedules.taskPayload')}</label>
          <input
            id={`${taskIdPrefix}-payload`}
            type="text"
            dir="ltr"
            value={form.payload}
            placeholder={t('schedules.payloadPlaceholder')}
            onChange={(e) => setForm({ ...form, payload: e.target.value })}
            className={`${DRAWER_INPUT} font-mono`}
          />
        </div>
        <div>
          <label htmlFor={`${taskIdPrefix}-offset`} className={DRAWER_LABEL}>{t('schedules.timeOffset')}</label>
          <input
            id={`${taskIdPrefix}-offset`}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            dir="ltr"
            value={String(form.timeOffset)}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '');
              const nextValue = digits === '' ? 0 : Math.min(900, Number(digits));
              setForm({ ...form, timeOffset: nextValue });
            }}
            className={`${DRAWER_INPUT} font-mono`}
          />
          <p className="mt-1.5 text-[11px] text-fg-dim">{t('schedules.timeOffsetHint')}</p>
        </div>
        <div className="border-t border-foreground/[0.06] pt-2">
          <ToggleSwitch
            label={t('schedules.continueOnFailure')}
            checked={form.continueOnFailure}
            onChange={(continueOnFailure) => setForm({ ...form, continueOnFailure })}
          />
        </div>
      </form>
    </Drawer>
  );
}
