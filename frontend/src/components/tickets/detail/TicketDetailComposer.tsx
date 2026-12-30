'use client';

import React, { useRef, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Loader2, RotateCcw, Send } from 'lucide-react';
import { TicketStatus } from '../types';
import { useCurrency } from '@/hooks/useCurrency';
import { useParams } from '@/i18n/routing';
import { useTicketMentions } from '@/hooks/tickets';
import { TicketMentionsDropdown } from '../TicketMentionsDropdown';

interface TicketDetailComposerProps {
  status: TicketStatus;
  replyText: string;
  replying: boolean;
  statusBusy: boolean;
  onTextChange: (val: string) => void;
  onSend: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void;
  onReopen: () => void;
}

export function TicketDetailComposer({
  status,
  replyText,
  replying,
  statusBusy,
  onTextChange,
  onSend,
  onKeyDown,
  onReopen,
}: TicketDetailComposerProps) {
  const t = useTranslations('Tickets');  const { currency } = useCurrency();
  const replyAllowed = status === 'open' || status === 'pending';
  const editorRef = useRef<HTMLDivElement>(null);
  const { id } = useParams() as { id: string };

  const {
    mentionsData,
    mentionQuery,
    filteredServers,
    filteredPayments,
    handleInput,
    insertMentionPill,
  } = useTicketMentions(editorRef, onTextChange, id);

  useEffect(() => {
    if (replyText === '' && editorRef.current) {
      if (editorRef.current.innerHTML !== '') editorRef.current.innerHTML = '';
    }
  }, [replyText]);

  if (!replyAllowed) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-foreground/[0.05] bg-foreground/[0.02] px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <Check size={14} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold text-fg-muted">{t('ticketStatus', { status })}</span>
          <span className="text-xs text-fg-dim">{t('repliesDisabled')}</span>
        </div>
        <button
          type="button"
          onClick={onReopen}
          disabled={statusBusy}
          className="ms-auto shrink-0 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors bg-[#FF5722] text-white hover:bg-[#ff6939] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RotateCcw size={14} className="shrink-0" /> {t('reopenTicket')}
        </button>
      </div>
    );
  }

  const overLimit = replyText.length > 5000;

  return (
    <div className="relative flex items-end gap-2 sm:gap-3 rounded-[24px] bg-surface-card ps-4 sm:ps-5 pe-2.5 sm:pe-3 py-2 sm:py-2.5">
      <TicketMentionsDropdown
        mentionsData={mentionsData}
        mentionQuery={mentionQuery}
        filteredServers={filteredServers}
        filteredPayments={filteredPayments}
        currency={currency}
        onSelectMention={insertMentionPill}
      />

      <div className="flex flex-1 min-w-0 flex-col justify-end">
        <div
          ref={editorRef}
          contentEditable={!replying}
          onInput={handleInput}
          onKeyDown={(e) => {
            if (mentionQuery !== null && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Enter')) {
              if (e.key === 'Enter') e.preventDefault(); 
            } else if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (!overLimit && replyText.trim()) onSend();
            } else {
              onKeyDown(e);
            }
          }}
          className={`w-full overflow-y-auto bg-transparent py-2 ps-1 text-sm leading-[1.6] text-foreground/90 outline-none min-h-[36px] max-h-[128px] break-words whitespace-pre-wrap ${replying ? 'opacity-50' : ''}`}
          data-placeholder={t('typeMessagePlaceholder')}
        />
        <div className="flex justify-end pe-2 pb-1">
          <span className={`text-[10px] font-medium tabular-nums ${overLimit ? 'text-red-600 dark:text-red-400' : 'text-fg-faint'}`}>
            {replyText.length} / 5000
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-end mb-0.5">
        <button
          type="button"
          onClick={onSend}
          disabled={replying || !replyText.trim() || overLimit}
          aria-label={replying ? t('replying') : t('sendReply')}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-all active:scale-95 ${
            !replyText.trim() || overLimit
              ? 'bg-surface-highest text-fg-dim'
              : 'bg-[#FF5722] text-white hover:bg-[#FF6B32]'
          } ${replying ? 'opacity-50' : ''}`}
        >
          {replying ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} className="me-0.5 mt-0.5" />}
        </button>
      </div>
    </div>
  );
}
