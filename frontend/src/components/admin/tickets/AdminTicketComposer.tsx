'use client';

import React, { useRef, useEffect } from 'react';
import { Loader2, Send, Lock, Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useParams } from '@/i18n/routing';
import { useCurrency } from '@/hooks/useCurrency';
import { useTicketMentions } from '@/hooks/tickets';
import { TicketMentionsDropdown } from '@/components/tickets/TicketMentionsDropdown';

interface AdminTicketComposerProps {
  replyText:        string;
  replying:         boolean;
  internal:         boolean;
  canSend:          boolean;
  onTextChange:     (val: string) => void;
  onSend:           () => void;
  onKeyDown:        (e: React.KeyboardEvent<HTMLElement>) => void;
  onToggleInternal: () => void;
}

export function AdminTicketComposer({
  replyText, replying, internal, canSend,
  onTextChange, onSend, onKeyDown, onToggleInternal,
}: AdminTicketComposerProps) {
  const t = useTranslations('AdminTickets');  const { currency } = useCurrency();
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

  if (!canSend) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-foreground/[0.05] bg-foreground/[0.02] px-5 py-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center text-red-600 dark:text-red-400">
          <Lock size={14} />
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold text-fg-muted">{t('ticketDeleted')}</span>
          <span className="text-xs text-fg-dim">{t('repliesDisabledDeleted')}</span>
        </div>
      </div>
    );
  }

  const overLimit = replyText.length > 5000;

  return (
    <div className={`relative flex items-end gap-2 sm:gap-3 rounded-[24px] ps-4 sm:ps-5 pe-2.5 sm:pe-3 py-2 sm:py-2.5 transition-colors ${
      internal
        ? 'bg-amber-50 border border-amber-300 dark:bg-yellow-950/40 dark:border-yellow-700/30'
        : 'bg-surface-card'
    }`}>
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
          className={`w-full overflow-y-auto bg-transparent py-2 ps-1 text-sm leading-[1.6] outline-none min-h-[36px] max-h-[128px] break-words whitespace-pre-wrap ${replying ? 'opacity-50' : ''} ${
            internal ? 'text-amber-950 dark:text-yellow-100' : 'text-foreground/90'
          }`}
          data-tone={internal ? 'internal' : undefined}
          data-placeholder={internal ? t('writeInternalNotePlaceholder') : t('typeReplyPlaceholder')}
        />
        <div className="flex items-center justify-between gap-2 pb-1 pe-2">
          <button
            type="button"
            onClick={onToggleInternal}
            disabled={replying}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-full ps-1 py-1 text-[11px] font-medium transition-colors ${
              internal
                ? 'text-amber-600 dark:text-yellow-400 hover:text-amber-700 dark:hover:text-yellow-300'
                : 'text-fg-faint hover:text-fg-muted'
            }`}
          >
            {internal ? <EyeOff size={11} className="shrink-0" /> : <Eye size={11} className="shrink-0" />}
            {internal ? t('internalNote') : t('publicReply')}
          </button>

          <span className={`shrink-0 text-[10px] font-medium tabular-nums ${overLimit ? 'text-red-600 dark:text-red-400' : 'text-fg-faint'}`}>
            {replyText.length} / 5000
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-end mb-0.5">
        <button
          type="button"
          onClick={onSend}
          disabled={replying || !replyText.trim() || overLimit}
          aria-label={t('sendReply')}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-all active:scale-95 ${
            !replyText.trim() || overLimit
              ? 'bg-surface-highest text-fg-dim'
              : internal
                ? 'bg-yellow-600 text-white hover:bg-yellow-500'
                : 'bg-[#FF5722] text-white hover:bg-[#FF6B32]'
          } ${replying ? 'opacity-50' : ''}`}
        >
          {replying ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} className="me-0.5 mt-0.5" />}
        </button>
      </div>
    </div>
  );
}
