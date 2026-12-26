'use client';

import React, { useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations, useLocale } from 'next-intl';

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
  const locale = useLocale();

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setConfirmText('');
      setIsUnbanning(false);
    }
  }

  const isConfirmed = confirmText.trim().toLowerCase() === username.trim().toLowerCase();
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

  const entitySubText = [userEmail, userId ? `ID: ${userId}` : ''].filter(Boolean).join(' • ');

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('unbanDrawerTitle')}
      subtitle={t('unbanDrawerSubtitle')}
      footer={
        <div className="flex items-center justify-end w-full">
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isConfirmDisabled}
            className={`flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium transition-all ${isConfirmDisabled
                ? 'bg-surface-1 text-fg-faint cursor-not-allowed'
                : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm'
              }`}
          >
            {isUnbanning ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <ShieldCheck size={16} />
            )}
            {isUnbanning ? t('unbanningBtn') : t('unbanSubmitBtn')}
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold text-fg-body truncate leading-snug">
            {username}
          </h2>
          {entitySubText && (
            <p className="mt-0.5 text-[11px] font-medium text-fg-dim truncate">
              {entitySubText}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4 pb-4 border-b border-foreground/[0.07]">
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-widest text-fg-dim">
              {t('banReasonLabel')}
            </span>
            <p className="mt-1 text-xs text-fg-secondary leading-relaxed break-words">
              {banReason || t('noReasonProvided')}
            </p>
          </div>

          <div>
            <span className="block text-[10px] font-medium uppercase tracking-widest text-fg-dim">
              {t('expires')}
            </span>
            <span className="mt-1 block text-xs font-medium text-fg-secondary">
              {banUntil ? new Date(banUntil).toLocaleString(locale) : t('permanent')}
            </span>
          </div>
        </div>

        <div className="border-l-2 border-emerald-500 pl-4 py-1 mb-6">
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
              {username}
            </span>
            {promptSuffix}
          </label>
          <div className="flex overflow-hidden rounded-lg border border-line-subtle bg-surface-4 focus-within:border-emerald-500 transition-colors">
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={username.toUpperCase()}
              className="min-w-0 flex-1 bg-transparent px-3.5 py-3 text-sm text-foreground outline-none placeholder:text-fg-subtle font-mono"
            />
          </div>
        </div>
      </div>
    </Drawer>
  );
}

export default UnbanUserDrawer;
