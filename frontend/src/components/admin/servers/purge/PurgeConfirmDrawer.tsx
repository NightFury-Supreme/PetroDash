'use client';

import React, { useState } from 'react';
import { AlertTriangle, Loader2, ShieldAlert, Trash2 } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useFormatter, useTranslations } from 'next-intl';
import type { RunPurgePayload } from '@/hooks/admin/settings/useServerPurge';

export interface PurgeConfirmRequest {
  initialTarget: 'suspended' | 'all';
}

interface PurgeConfirmDrawerProps {
  request: PurgeConfirmRequest | null;
  totalServers: number;
  suspendedServers: number;
  eligibleSuspendedServers: number;
  running: boolean;
  onClose: () => void;
  onConfirm: (payload: RunPurgePayload) => Promise<void>;
}

function getExpectedPhrase(target: 'suspended' | 'all'): string {
  return target === 'suspended' ? 'PURGE SUSPENDED' : 'PURGE ALL SERVERS';
}

export function PurgeConfirmDrawer({
  request,
  totalServers,
  suspendedServers,
  eligibleSuspendedServers,
  running,
  onClose,
  onConfirm,
}: PurgeConfirmDrawerProps) {
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  const [prevKey, setPrevKey] = useState<string | null>(null);
  const [target, setTarget] = useState<'suspended' | 'all'>('suspended');
  const [confirmText, setConfirmText] = useState('');
  const [respectTimer, setRespectTimer] = useState(false);

  const reqKey = request ? request.initialTarget : null;
  if (reqKey !== prevKey) {
    setPrevKey(reqKey);
    if (request) {
      setTarget(request.initialTarget);
    }
    setConfirmText('');
    setRespectTimer(false);
  }

  const expected = request ? getExpectedPhrase(target) : '';
  const isMatch = expected !== '' && confirmText.trim().toUpperCase() === expected;

  const affectedCount = (() => {
    if (!request) return 0;
    if (target === 'all') return totalServers;
    return respectTimer ? eligibleSuspendedServers : suspendedServers;
  })();

  const handleSelectTarget = (next: 'suspended' | 'all') => {
    if (next === target) return;
    setTarget(next);
    setConfirmText('');
  };

  const handleConfirm = async () => {
    if (!request || !isMatch || running || affectedCount === 0) return;
    await onConfirm({
      target,
      respectTimer: target === 'suspended' ? respectTimer : undefined,
      confirmText: confirmText.trim(),
    });
    onClose();
  };

  const title = target === 'suspended'
    ? t('purgeConfirmAllSuspendedTitle')
    : t('purgeConfirmAllServersTitle');

  return (
    <Drawer
      isOpen={Boolean(request)}
      onClose={onClose}
      closeOnEscape={!running}
      title={title}
      subtitle={t('purgeConfirmSubtitle', { count: format.number(affectedCount) })}
      icon={<Trash2 size={18} className="text-red-500" />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={running}
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-line-subtle bg-surface-5 px-3.5 text-xs sm:text-sm font-medium text-fg-secondary transition hover:bg-surface-card disabled:opacity-50"
          >
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!isMatch || running || affectedCount === 0}
            className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 text-xs sm:text-sm font-medium transition ${
              !isMatch || running || affectedCount === 0
                ? 'cursor-not-allowed bg-surface-1 text-fg-faint'
                : 'bg-red-500 text-white hover:bg-red-600'
            }`}
          >
            {running ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            {t('purgeConfirmButton')}
          </button>
        </div>
      }
    >
      <div className="space-y-6 py-2">
        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
            {t('purgeTargetLabel')}
          </p>
          <div className="flex w-full items-center gap-4">
            <button
              type="button"
              aria-pressed={target === 'suspended'}
              disabled={running || suspendedServers === 0}
              onClick={() => handleSelectTarget('suspended')}
              className={`relative inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap px-3 text-[13px] font-medium transition-colors duration-200 ${
                target === 'suspended' ? 'text-foreground' : 'text-fg-dim hover:text-fg-body'
              } disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <ShieldAlert size={14} />
              <span>{t('purgeTargetSuspended')}</span>
              <span
                aria-hidden="true"
                className={`absolute bottom-0.5 left-1/2 h-[2px] w-7 -translate-x-1/2 rounded-full bg-[#FF5722] transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none ${
                  target === 'suspended' ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                }`}
              />
            </button>
            <span aria-hidden="true" className="h-4 w-px shrink-0 bg-foreground/15" />
            <button
              type="button"
              aria-pressed={target === 'all'}
              disabled={running || totalServers === 0}
              onClick={() => handleSelectTarget('all')}
              className={`relative inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap px-3 text-[13px] font-medium transition-colors duration-200 ${
                target === 'all' ? 'text-foreground' : 'text-fg-dim hover:text-fg-body'
              } disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <Trash2 size={14} />
              <span>{t('purgeTargetAll')}</span>
              <span
                aria-hidden="true"
                className={`absolute bottom-0.5 left-1/2 h-[2px] w-7 -translate-x-1/2 rounded-full bg-[#FF5722] transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none ${
                  target === 'all' ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="border-s-2 border-red-500 ps-4 py-1">
          <div className="mb-3 flex items-center gap-2 text-red-500">
            <AlertTriangle size={14} />
            <span className="text-xs font-bold uppercase tracking-wider">{t('purgeWarningHeading')}</span>
          </div>
          <ul className="space-y-2 text-xs text-fg-muted">
            <li className="flex items-start gap-2.5">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-red-500" />
              <span>{t('purgeWarningForceDelete')}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-red-500" />
              <span>{t('purgeWarningIrreversible')}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-red-500" />
              <span>{t('purgeWarningManagedOnly')}</span>
            </li>
          </ul>
        </div>

        {target === 'suspended' && (
          <div className="border-t border-foreground/[0.06] pt-5">
            <ToggleSwitch
              label={t('purgeRespectTimer')}
              description={t('purgeRespectTimerDesc')}
              checked={respectTimer}
              onChange={setRespectTimer}
              disabled={running}
            />
          </div>
        )}

        <div className="border-t border-foreground/[0.06] pt-5">
          <label className="mb-2 block text-[11px] font-medium uppercase tracking-[0.08em] text-fg-muted">
            {t('purgeTypeToConfirm', { phrase: expected })}
          </label>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={expected}
            disabled={running}
            className="w-full rounded-lg border border-line-subtle bg-surface-4 px-3.5 py-3 font-mono text-sm text-foreground outline-none transition placeholder:text-fg-subtle focus:border-red-500"
          />
        </div>
      </div>
    </Drawer>
  );
}
