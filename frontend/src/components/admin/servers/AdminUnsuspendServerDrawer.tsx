'use client';

import React, { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { CheckCircle2, Loader2, PlayCircle } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/ToastProvider';
import type { AdminServer } from './types';

interface AdminUnsuspendServerDrawerProps {
  server: AdminServer | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (id: string) => Promise<void>;
}

export function AdminUnsuspendServerDrawer({
  server,
  isOpen,
  onClose,
  onConfirm,
}: AdminUnsuspendServerDrawerProps) {
  const t = useTranslations('admin.servers');
  const tDash = useTranslations('Dashboard');
  const tErrorBackend = useTranslations('BackendErrors');
  const format = useFormatter();
  const { showError } = useToast();

  const [confirmText, setConfirmText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setConfirmText('');
      setSubmitting(false);
    }
  }

  if (!server) return null;

  const isConfirmed = confirmText.trim().toLowerCase() === server.name.trim().toLowerCase();
  const isConfirmDisabled = !isConfirmed || submitting;

  const formattedExpiry = server.suspendedUntil
    ? format.dateTime(new Date(server.suspendedUntil), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
    : t('permanentSuspension');

  const confirmPrompt = t('unsuspendConfirmPrompt', { name: '@@NAME@@' });
  const [promptPrefix, promptSuffix] = confirmPrompt.split('@@NAME@@');

  const handleSubmit = async () => {
    if (isConfirmDisabled) return;
    setSubmitting(true);
    try {
      await onConfirm(server.id);
      onClose();
    } catch (err: unknown) {
      const errKey = err instanceof Error ? err.message : 'ERR_PANEL_UNSUSPEND_FAILED';
      const message = tErrorBackend.has(errKey) ? tErrorBackend(errKey) : (err instanceof Error ? err.message : t('errors.failedToUnsuspend'));
      showError(message);
      setSubmitting(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('unsuspendTitle')}
      subtitle={t('unsuspendSubtitle')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isConfirmDisabled}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-all ${
              isConfirmDisabled
                ? 'bg-surface-1 text-fg-faint cursor-not-allowed'
                : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm'
            }`}
          >
            {submitting ? (
              <Loader2 size={14} className="animate-spin shrink-0" />
            ) : (
              <PlayCircle size={14} className="shrink-0" />
            )}
            <span>{submitting ? t('unsuspendingBtn') : t('confirmUnsuspend')}</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="border-b border-foreground/[0.07] pb-5">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-fg-body truncate leading-snug">
              {server.name}
            </h2>
            <p className="mt-0.5 text-[11px] font-medium text-fg-dim truncate font-mono">
              {server.id} {server.uuid ? `• UUID: ${server.uuid.split('-')[0]}` : ''}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-foreground/[0.07]">
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-widest text-fg-dim">
              {t('currentReason')}
            </span>
            <p className="mt-1 text-xs text-fg-secondary leading-relaxed break-words">
              {server.suspensionReason === 'renewal_expired'
                ? tDash('renewal.statusExpired')
                : (server.suspensionReason || t('noReasonProvided'))}
            </p>
          </div>

          <div>
            <span className="block text-[10px] font-medium uppercase tracking-widest text-fg-dim">
              {t('currentExpiry')}
            </span>
            <span className="mt-1 block text-xs font-medium text-fg-secondary tabular-nums">
              {formattedExpiry}
            </span>
          </div>
        </div>

        <div className="border-s-2 border-emerald-500 ps-4 py-1 mb-6">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 mb-3">
            <CheckCircle2 size={14} />
            <span className="text-xs font-bold uppercase tracking-wider">
              {t('beforeYouContinue')}
            </span>
          </div>
          <p className="text-xs text-fg-muted leading-relaxed">
            {t('unsuspendNotice')}
          </p>
        </div>

        <div className="pt-6 border-t border-foreground/[0.06]">
          <label className="block text-[11px] font-medium uppercase tracking-[0.08em] text-fg-muted mb-2">
            {promptPrefix}
            <span className="text-foreground font-semibold">
              {server.name}
            </span>
            {promptSuffix}
          </label>
          <div className="flex overflow-hidden rounded-lg border border-line-subtle bg-surface-4 focus-within:border-emerald-500 transition-colors">
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={server.name.toUpperCase()}
              className="min-w-0 flex-1 bg-transparent px-3.5 py-3 text-sm text-foreground outline-none placeholder:text-fg-subtle font-mono"
            />
          </div>
        </div>
      </div>
    </Drawer>
  );
}
