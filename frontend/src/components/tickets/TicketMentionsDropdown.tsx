'use client';

import React from 'react';
import { Loader2, Server, FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { MentionServer, MentionPayment } from '@/hooks/tickets';

interface TicketMentionsDropdownProps {
  mentionsData: { servers: MentionServer[]; payments: MentionPayment[] } | null;
  mentionQuery: string | null;
  filteredServers: MentionServer[];
  filteredPayments: MentionPayment[];
  currency: string;
  onSelectMention: (type: 'server' | 'invoice', id: string, name: string) => void;
  className?: string;
}

export function TicketMentionsDropdown({
  mentionsData,
  mentionQuery,
  filteredServers,
  filteredPayments,
  currency,
  onSelectMention,
  className = '',
}: TicketMentionsDropdownProps) {
  const t = useTranslations('Tickets');
  const tCommon = useTranslations('Common');

  if (mentionQuery === null) return null;

  return (
    <div
      className={`absolute bottom-full mb-2 start-0 w-[min(20rem,calc(100vw-2rem))] max-h-60 overflow-y-auto rounded-xl border border-foreground/[0.06] bg-surface-5 p-2 shadow-xl z-50 ${className}`}
    >
      {!mentionsData ? (
        <div className="p-3 text-center text-xs text-foreground/40 flex items-center justify-center gap-2">
          <Loader2 size={12} className="animate-spin" /> {tCommon('loading')}
        </div>
      ) : filteredServers.length === 0 && filteredPayments.length === 0 ? (
        <div className="p-3 text-center text-xs text-foreground/40">{t('noMatches')}</div>
      ) : (
        <>
          {filteredServers.length > 0 && (
            <div className="mb-2">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-foreground/30">
                {t('servers')}
              </div>
              {filteredServers.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectMention('server', s.id, s.name)}
                  className="w-full min-w-0 flex items-center gap-2 rounded-lg px-2 py-1.5 text-start hover:bg-foreground/5 transition-colors"
                >
                  <Server size={14} className="shrink-0 text-[#FF5722]" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-xs font-medium text-foreground/80">{s.name}</span>
                    <span className="truncate text-[10px] text-foreground/40 font-mono">
                      {s.identifier || s.id}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
          {filteredPayments.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-foreground/30">
                {t('invoices')}
              </div>
              {filteredPayments.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    onSelectMention('invoice', p.id, `${t('invoiceLabel')}${p.id.slice(-6).toUpperCase()}`)
                  }
                  className="w-full min-w-0 flex items-center gap-2 rounded-lg px-2 py-1.5 text-start hover:bg-foreground/5 transition-colors"
                >
                  <FileText size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-xs font-medium text-foreground/80">
                      {t('invoiceLabel')}{p.id.slice(-6).toUpperCase()}
                    </span>
                    <span className="truncate text-[10px] text-foreground/40 tabular-nums">
                      {p.amount} {currency}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
