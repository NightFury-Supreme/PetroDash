'use client';

import React from 'react';
import { Check, CheckCircle2, Inbox, Loader2, RotateCcw, ShieldOff, XCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface AdminTicketActionButtonsProps {
  deletedByUser?: boolean;
  status: string;
  actionBusy: string | null;
  actionDone: string | null;
  onAction: (action: 'close' | 'resolve' | 'delete' | 'restore' | 'reopen') => void;
  layout?: 'sidebar' | 'footer';
}

export function AdminTicketActionButtons({
  deletedByUser,
  status,
  actionBusy,
  actionDone,
  onAction,
  layout = 'sidebar',
}: AdminTicketActionButtonsProps) {
  const t = useTranslations('AdminTickets');
  const isFooter = layout === 'footer';
  const baseBtn = isFooter
    ? 'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed'
    : 'w-full rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2';

  const containerCls = isFooter
    ? 'flex w-full flex-wrap items-center justify-end gap-2'
    : 'flex flex-col gap-2';

  if (deletedByUser) {
    return (
      <div className={containerCls}>
        <button
          type="button"
          onClick={() => onAction('restore')}
          disabled={Boolean(actionBusy)}
          className={`${baseBtn} border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/[0.12]`}
        >
          {actionBusy === 'restore' ? (
            <><Loader2 size={14} className="animate-spin shrink-0" /> {t('restoring')}</>
          ) : actionDone === 'restore' ? (
            <><Check size={14} className="shrink-0" /> {t('restored')}</>
          ) : (
            <><RotateCcw size={14} className="shrink-0" /> {t('restoreTicket')}</>
          )}
        </button>
      </div>
    );
  }

  return (
    <div className={containerCls}>
      {(status === 'closed' || status === 'resolved') ? (
        <button
          type="button"
          onClick={() => onAction('reopen')}
          disabled={Boolean(actionBusy)}
          className={`${baseBtn} border-foreground/[0.08] bg-foreground/[0.03] text-foreground/70 hover:bg-foreground/[0.07]`}
        >
          {actionBusy === 'reopen' ? (
            <><Loader2 size={14} className="animate-spin shrink-0" /> {t('reopening')}</>
          ) : actionDone === 'reopen' ? (
            <><Check size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" /> {t('reopened')}</>
          ) : (
            <><Inbox size={14} className="shrink-0" /> {t('reopenTicket')}</>
          )}
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={() => onAction('resolve')}
            disabled={Boolean(actionBusy)}
            className={`${baseBtn} border-[#FF5722]/25 bg-[#FF5722]/[0.06] text-[#FF5722] hover:bg-[#FF5722]/[0.12]`}
          >
            {actionBusy === 'resolve' ? (
              <><Loader2 size={14} className="animate-spin shrink-0" /> {t('resolving')}</>
            ) : actionDone === 'resolve' ? (
              <><Check size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" /> {t('resolved')}</>
            ) : (
              <><CheckCircle2 size={14} className="shrink-0" /> {t('resolveTicket')}</>
            )}
          </button>
          <button
            type="button"
            onClick={() => onAction('close')}
            disabled={Boolean(actionBusy)}
            className={`${baseBtn} border-foreground/[0.08] bg-foreground/[0.03] text-foreground/70 hover:bg-foreground/[0.07]`}
          >
            {actionBusy === 'close' ? (
              <><Loader2 size={14} className="animate-spin shrink-0" /> {t('closing')}</>
            ) : actionDone === 'close' ? (
              <><Check size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" /> {t('closed')}</>
            ) : (
              <><XCircle size={14} className="shrink-0" /> {t('closeTicket')}</>
            )}
          </button>
        </>
      )}
      <button
        type="button"
        onClick={() => onAction('delete')}
        disabled={Boolean(actionBusy)}
        className={`${baseBtn} border-red-500/20 bg-red-500/[0.04] text-red-500/80 hover:bg-red-500/[0.10]`}
      >
        {actionBusy === 'delete' ? (
          <><Loader2 size={14} className="animate-spin shrink-0" /> {t('deleting')}</>
        ) : (
          <><ShieldOff size={14} className="shrink-0" /> {t('softDelete')}</>
        )}
      </button>
    </div>
  );
}
