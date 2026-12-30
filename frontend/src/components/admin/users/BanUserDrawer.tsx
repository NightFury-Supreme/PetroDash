'use client';

import React, { useState } from 'react';
import { AlertTriangle, Loader2, Gavel } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';

export interface BanUserData {
  reason: string;
  durationMinutes?: number;
}

export interface BanUserDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (data: BanUserData) => Promise<void> | void;
  username: string;
  userId?: string;
  userEmail?: string;
}

export function BanUserDrawer({
  isOpen,
  onClose,
  onConfirm,
  username,
  userId,
  userEmail,
}: BanUserDrawerProps) {
  const [reason, setReason] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [isBanning, setIsBanning] = useState(false);

  const { showError } = useToast();
  const t = useTranslations('admin.users');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [snapshot, setSnapshot] = useState({ username, userId, userEmail });
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setReason('');
      setDurationMinutes('');
      setConfirmText('');
      setIsBanning(false);
      setSnapshot({ username, userId, userEmail });
    }
  } else if (isOpen && (snapshot.username !== username || snapshot.userId !== userId || snapshot.userEmail !== userEmail)) {
    setSnapshot({ username, userId, userEmail });
  }

  const displayUsername = isOpen ? username : snapshot.username;
  const displayUserId = isOpen ? userId : snapshot.userId;
  const displayUserEmail = isOpen ? userEmail : snapshot.userEmail;

  const isConfirmed = confirmText.trim().toLowerCase() === displayUsername.trim().toLowerCase();
  const isConfirmDisabled = !isConfirmed || isBanning;

  const confirmPrompt = t('banConfirmPrompt', { name: '@@NAME@@' });
  const [promptPrefix, promptSuffix] = confirmPrompt.split('@@NAME@@');

  const handleConfirm = async () => {
    if (isConfirmDisabled) return;
    setIsBanning(true);

    try {
      const parsedMinutes = durationMinutes.trim() ? Number(durationMinutes) : undefined;
      await onConfirm({
        reason: reason.trim() || t('defaultBanReason'),
        durationMinutes: parsedMinutes && parsedMinutes > 0 ? parsedMinutes : undefined,
      });
      onClose();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : '';
      const translatedMsg =
        errMsg && tErrorBackend.has(errMsg)
          ? tErrorBackend(errMsg)
          : errMsg || tCommon('error');
      showError(translatedMsg);
      setIsBanning(false);
    }
  };

  const entitySubText = [displayUserEmail, displayUserId ? `ID: ${displayUserId}` : ''].filter(Boolean).join(' • ');

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('banDrawerTitle')}
      subtitle={t('banDrawerSubtitle')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isConfirmDisabled}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
              isConfirmDisabled
                ? 'bg-surface-1 text-fg-faint cursor-not-allowed'
                : 'bg-red-500 text-white hover:bg-red-600 shadow-sm'
            }`}
          >
            {isBanning ? (
              <Loader2 size={14} className="animate-spin shrink-0" />
            ) : (
              <Gavel size={14} className="shrink-0" />
            )}
            {isBanning ? t('banningBtn') : t('banSubmitBtn')}
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="border-b border-foreground/[0.07] pb-5">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-fg-body truncate leading-snug">
              {displayUsername}
            </h2>
            {entitySubText && (
              <p className="mt-0.5 text-[11px] font-medium text-fg-dim truncate">
                {entitySubText}
              </p>
            )}
          </div>
        </div>

        <div className="border-s-2 border-red-500 ps-4 py-1 mb-6">
          <div className="flex items-center gap-2 text-red-500 mb-3">
            <AlertTriangle size={14} />
            <span className="text-xs font-bold uppercase tracking-wider">
              {t('restrictions')}
            </span>
          </div>
          <ul className="space-y-2">
            <li className="flex items-start gap-2.5 text-xs text-fg-muted">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-red-500" />
              <span>{t('banWarning1')}</span>
            </li>
            <li className="flex items-start gap-2.5 text-xs text-fg-muted">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-red-500" />
              <span>{t('banWarning2')}</span>
            </li>
            <li className="flex items-start gap-2.5 text-xs text-fg-muted">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-red-500" />
              <span>{t('banWarning3')}</span>
            </li>
          </ul>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5">
              {t('banReasonLabel')}
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder={t('banReasonPlaceholder')}
              className="w-full rounded-lg border border-line-subtle bg-surface-4 p-3 text-sm text-foreground placeholder:text-fg-subtle outline-none focus:border-[#FF5722] transition-colors resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5">
              {t('banDurationLabel')}
            </label>
            <input
              type="number"
              min="1"
              step="1"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              placeholder={t('banDurationPlaceholder')}
              className="w-full rounded-lg border border-line-subtle bg-surface-4 px-3.5 py-2.5 text-sm text-foreground placeholder:text-fg-subtle outline-none focus:border-[#FF5722] transition-colors"
            />
            <p className="mt-1.5 text-[11px] text-fg-dim leading-normal">
              {t('banDurationHelper')}
            </p>
          </div>
        </div>

        <div className="pt-6 border-t border-foreground/[0.06]">
          <label className="block text-[11px] font-medium uppercase tracking-[0.08em] text-fg-muted mb-2">
            {promptPrefix}
            <span className="text-foreground font-semibold">
              {displayUsername}
            </span>
            {promptSuffix}
          </label>
          <div className="flex overflow-hidden rounded-lg border border-line-subtle bg-surface-4 focus-within:border-red-500 transition-colors">
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={displayUsername.toUpperCase()}
              className="min-w-0 flex-1 bg-transparent px-3.5 py-3 text-sm text-foreground outline-none placeholder:text-fg-subtle font-mono"
            />
          </div>
        </div>
      </div>
    </Drawer>
  );
}
