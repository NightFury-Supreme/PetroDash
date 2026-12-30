'use client';

import React, { useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations, useFormatter } from 'next-intl';

export interface UnbanUserDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  username: string;
  userId?: string;
  userEmail?: string;
  banReason?: string;
  banUntil?: string | null;
}

export function UnbanUserDrawer({
  isOpen,
  onClose,
  onConfirm,
  username,
  userId,
  userEmail,
  banReason,
  banUntil,
}: UnbanUserDrawerProps) {
  const [confirmText, setConfirmText] = useState('');
  const [isUnbanning, setIsUnbanning] = useState(false);

  const { showError } = useToast();
  const t = useTranslations('admin.users');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const format = useFormatter();

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [snapshot, setSnapshot] = useState({ username, userId, userEmail, banReason, banUntil });
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setConfirmText('');
      setIsUnbanning(false);
      setSnapshot({ username, userId, userEmail, banReason, banUntil });
    }
  } else if (
    isOpen &&
    (snapshot.username !== username || snapshot.userId !== userId || snapshot.userEmail !== userEmail || snapshot.banReason !== banReason || snapshot.banUntil !== banUntil)
  ) {
    setSnapshot({ username, userId, userEmail, banReason, banUntil });
  }

  const displayUsername = isOpen ? username : snapshot.username;
  const displayUserId = isOpen ? userId : snapshot.userId;
  const displayUserEmail = isOpen ? userEmail : snapshot.userEmail;
  const displayBanReason = isOpen ? banReason : snapshot.banReason;
  const displayBanUntil = isOpen ? banUntil : snapshot.banUntil;

  const isConfirmed = confirmText.trim().toLowerCase() === displayUsername.trim().toLowerCase();
  const isConfirmDisabled = !isConfirmed || isUnbanning;

  const confirmPrompt = t('unbanConfirmPrompt', { name: '@@NAME@@' });
  const [promptPrefix, promptSuffix] = confirmPrompt.split('@@NAME@@');

  const handleConfirm = async () => {
    if (isConfirmDisabled) return;
    setIsUnbanning(true);

    try {
      await onConfirm();
      onClose();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : '';
      const translatedMsg =
        errMsg && tErrorBackend.has(errMsg)
          ? tErrorBackend(errMsg)
          : errMsg || tCommon('error');
      showError(translatedMsg);
      setIsUnbanning(false);
    }
  };

  const entitySubText = [displayUserEmail, displayUserId ? `ID: ${displayUserId}` : ''].filter(Boolean).join(' • ');

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('unbanDrawerTitle')}
      subtitle={t('unbanDrawerSubtitle')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isConfirmDisabled}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${isConfirmDisabled
                ? 'bg-surface-1 text-fg-faint cursor-not-allowed'
                : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm'
              }`}
          >
            {isUnbanning ? (
              <Loader2 size={14} className="animate-spin shrink-0" />
            ) : (
              <ShieldCheck size={14} className="shrink-0" />
            )}
            {isUnbanning ? t('unbanningBtn') : t('unbanSubmitBtn')}
          </button>
        </div>
      }
    >
      <div className="space-y-6">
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-foreground/[0.07]">
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-widest text-fg-dim">
              {t('banReasonLabel')}
            </span>
            <p className="mt-1 text-xs text-fg-secondary leading-relaxed break-words">
              {displayBanReason || t('noReasonProvided')}
            </p>
          </div>

          <div>
            <span className="block text-[10px] font-medium uppercase tracking-widest text-fg-dim">
              {t('expires')}
            </span>
            <span className="mt-1 block text-xs font-medium text-fg-secondary">
              {displayBanUntil ? format.dateTime(new Date(displayBanUntil), { dateStyle: 'medium', timeStyle: 'short' }) : t('permanent')}
            </span>
          </div>
        </div>

        <div className="border-s-2 border-emerald-500 ps-4 py-1 mb-6">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 mb-3">
            <CheckCircle2 size={14} />
            <span className="text-xs font-bold uppercase tracking-wider">
              {t('securityRestrictions')}
            </span>
          </div>
          <ul className="space-y-2">
            <li className="flex items-start gap-2.5 text-xs text-fg-muted">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
              <span>{t('unbanWarning1')}</span>
            </li>
            <li className="flex items-start gap-2.5 text-xs text-fg-muted">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
              <span>{t('unbanWarning2')}</span>
            </li>
            <li className="flex items-start gap-2.5 text-xs text-fg-muted">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
              <span>{t('unbanWarning3')}</span>
            </li>
          </ul>
        </div>

        <div className="pt-6 border-t border-foreground/[0.06]">
          <label className="block text-[11px] font-medium uppercase tracking-[0.08em] text-fg-muted mb-2">
            {promptPrefix}
            <span className="text-foreground font-semibold">
              {displayUsername}
            </span>
            {promptSuffix}
          </label>
          <div className="flex overflow-hidden rounded-lg border border-line-subtle bg-surface-4 focus-within:border-emerald-500 transition-colors">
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

export default UnbanUserDrawer;
