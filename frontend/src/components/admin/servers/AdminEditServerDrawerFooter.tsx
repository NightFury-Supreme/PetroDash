'use client';

import React from 'react';
import { Loader2, PauseCircle, PlayCircle, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AdminServer } from './types';

interface AdminEditServerDrawerFooterProps {
  server: AdminServer;
  canEdit: boolean;
  isDeleting: boolean;
  isSuspended: boolean;
  saving: boolean;
  saved: boolean;
  failed: boolean;
  name: string;
  onClose: () => void;
  onOpenDelete: () => void;
  onSave: () => void;
  onSuspend?: () => void;
  onUnsuspend?: () => void;
}

export function AdminEditServerDrawerFooter({
  server,
  canEdit,
  isDeleting,
  isSuspended,
  saving,
  saved,
  failed,
  name,
  onClose: _onClose,
  onOpenDelete,
  onSave,
  onSuspend,
  onUnsuspend,
}: AdminEditServerDrawerFooterProps) {
  const t = useTranslations('admin.servers');
  const tCommon = useTranslations('Common');

  return (
    <div className="flex w-full flex-wrap items-center justify-end gap-2">
      <button
        type="button"
        onClick={onOpenDelete}
        disabled={isDeleting || server?.status?.toLowerCase() === 'creating'}
        className={`inline-flex shrink-0 justify-center items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs sm:gap-2 sm:px-4 sm:text-sm font-medium transition-all ${
          isDeleting || server?.status?.toLowerCase() === 'creating'
            ? 'border-line bg-surface-1 text-fg-faint cursor-not-allowed'
            : 'border-red-500/20 bg-red-500/10 text-red-500 hover:bg-red-500/20'
        }`}
        title={server?.status?.toLowerCase() === 'creating' ? t('cannotDeleteCreating') : t('deleteServer')}
      >
        {isDeleting ? <Loader2 size={14} className="animate-spin shrink-0" /> : <Trash2 size={14} className="shrink-0" />}
        <span>{tCommon('delete')}</span>
      </button>

      {isSuspended ? (
        onUnsuspend && (
          <button
            type="button"
            onClick={onUnsuspend}
            className="inline-flex shrink-0 justify-center items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-transparent px-3 py-2 text-xs sm:gap-2 sm:px-4 sm:text-sm font-medium text-fg-secondary hover:border-line-card hover:text-foreground hover:bg-foreground/5 transition-all"
            title={t('unsuspendServer')}
          >
            <PlayCircle size={14} className="shrink-0" />
            <span>{t('unsuspendServer')}</span>
          </button>
        )
      ) : (
        onSuspend && (
          <button
            type="button"
            onClick={onSuspend}
            disabled={server?.status?.toLowerCase() === 'creating'}
            className={`inline-flex shrink-0 justify-center items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs sm:gap-2 sm:px-4 sm:text-sm font-medium transition-all ${
              server?.status?.toLowerCase() === 'creating'
                ? 'border-line bg-surface-1 text-fg-faint cursor-not-allowed'
                : 'border-line bg-transparent text-fg-dim hover:border-line-card hover:text-fg-secondary hover:bg-foreground/5'
            }`}
            title={t('suspendServer')}
          >
            <PauseCircle size={14} className="shrink-0" />
            <span>{t('suspendServer')}</span>
          </button>
        )
      )}

      {canEdit && (
        <button
          type="button"
          onClick={onSave}
          disabled={saving || saved || failed || !name.trim() || server?.status?.toLowerCase() === 'creating'}
          className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs sm:gap-2 sm:px-4 sm:text-sm font-medium transition-all ${
            saved
              ? 'bg-emerald-500 border border-emerald-500 text-white cursor-default'
              : failed
              ? 'bg-red-500 border border-red-500 text-white cursor-default'
              : saving || !name.trim() || server?.status?.toLowerCase() === 'creating'
              ? 'bg-surface-1 text-fg-faint border border-line cursor-not-allowed'
              : 'bg-[#FF5722] border border-[#FF5722] text-white hover:bg-[#F4511E]'
          }`}
        >
          {saving ? (
            <><Loader2 size={14} className="animate-spin shrink-0" /> {tCommon('saving')}</>
          ) : saved ? (
            tCommon('saved')
          ) : failed ? (
            t('failedToSave')
          ) : (
            tCommon('saveChanges')
          )}
        </button>
      )}
    </div>
  );
}
