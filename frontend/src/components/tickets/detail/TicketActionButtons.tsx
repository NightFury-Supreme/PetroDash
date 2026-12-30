'use client';

import React from 'react';
import { Check, CheckCircle2, Inbox, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface TicketActionButtonsProps {
  replyAllowed: boolean;
  status: string;
  statusBusy: boolean;
  statusDone?: 'resolved' | 'reopen' | null;
  onResolve: () => void;
  onReopen: () => void;
  layout?: 'sidebar' | 'footer';
}

export function TicketActionButtons({
  replyAllowed,
  status,
  statusBusy,
  statusDone,
  onResolve,
  onReopen,
  layout = 'sidebar',
}: TicketActionButtonsProps) {
  const t = useTranslations('Tickets');
  if (!replyAllowed && status !== 'resolved') return null;

  const isFooter = layout === 'footer';
  const baseBtn = isFooter
    ? 'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed'
    : 'w-full rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2';

  const containerCls = isFooter
    ? 'flex w-full flex-wrap items-center justify-end gap-2'
    : 'flex flex-col gap-2';

  return (
    <div className={containerCls}>
      {replyAllowed ? (
        <button
          type="button"
          disabled={statusBusy}
          onClick={onResolve}
          className={`${baseBtn} border-[#FF5722]/25 bg-[#FF5722]/[0.06] text-[#FF5722] hover:bg-[#FF5722]/[0.12]`}
        >
          {statusBusy && statusDone === null ? (
            <><Loader2 size={14} className="animate-spin shrink-0" /> {t('resolving')}</>
          ) : statusDone === 'resolved' ? (
            <><Check size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" /> {t('resolvedSuccess')}</>
          ) : (
            <><CheckCircle2 size={14} className="shrink-0" /> {t('resolveTicket')}</>
          )}
        </button>
      ) : (
        <button
          type="button"
          disabled={statusBusy}
          onClick={onReopen}
          className={`${baseBtn} border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/[0.12]`}
        >
          {statusBusy && statusDone === null ? (
            <><Loader2 size={14} className="animate-spin shrink-0" /> {t('reopening')}</>
          ) : statusDone === 'reopen' ? (
            <><Check size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" /> {t('reopenedSuccess')}</>
          ) : (
            <><Inbox size={14} className="shrink-0" /> {t('reopenTicket')}</>
          )}
        </button>
      )}
    </div>
  );
}
