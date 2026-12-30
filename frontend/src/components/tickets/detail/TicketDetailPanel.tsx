'use client';

import React from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import { Clipboard } from 'lucide-react';
import { TicketActionButtons } from './TicketActionButtons';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { Priority, TicketStatus } from '../types';
import { formatRelative } from '../utils';

interface TicketDetailPanelProps {
  ticketId:    string;
  status:      TicketStatus;
  category:    string;
  priority:    Priority;
  createdDate: string;
  updatedAt:   string;
  replyAllowed: boolean;
  statusBusy:  boolean;
  statusDone?: 'resolved' | 'reopen' | null;
  copied:      boolean;
  adminsInvolved: string;
  onResolve:   () => void;
  onReopen:    () => void;
  onCopyId:    () => void;
  hideActions?: boolean;
}

export function TicketDetailPanel({
  ticketId, status, category, priority, createdDate, updatedAt,
  replyAllowed, statusBusy, statusDone, copied, adminsInvolved,
  onResolve, onReopen, onCopyId, hideActions = false,
}: TicketDetailPanelProps) {
  const t = useTranslations('Tickets');
  const format = useFormatter();

  const relativeUpdated = (() => {
    try {
      return format.relativeTime(new Date(updatedAt), { now: new Date() });
    } catch {
      return formatRelative(updatedAt);
    }
  })();

  return (
    <aside className="flex w-full flex-col bg-background p-0 sm:p-2 lg:p-4">
      <div>
        <h3 className="mb-4 sm:mb-5 text-sm font-semibold text-foreground/90">{t('overview')}</h3>
        <div className="flex flex-col gap-5">
          
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-3 lg:gap-5 border-b border-foreground/[0.06] pb-4">
            <div className="min-w-0 lg:border-b lg:border-foreground/[0.06] lg:pb-4">
              <span className="text-xs sm:text-sm font-medium text-foreground/50 mb-1.5 lg:mb-2 block">
                {t('priority')}
              </span>
              <div className="text-sm font-medium text-foreground/70 capitalize">
                {t(`priorities.${priority.toLowerCase()}`)}
              </div>
            </div>

            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-medium text-foreground/50 mb-1.5 lg:mb-2 block">
                {t('status')}
              </span>
              <div className="flex items-center gap-2">
                <StatusIndicator status={status} label={t.has(status) ? t(status) : status} size="md" />
              </div>
            </div>
          </div>

          <div className="border-b border-foreground/[0.06] pb-4 flex flex-col gap-3">
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-foreground/40 shrink-0">{t('category')}</span>
              <span className="text-foreground/70 capitalize truncate text-end">{category}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-foreground/40 shrink-0">{t('ticketId')}</span>
              <button
                type="button"
                onClick={onCopyId}
                className="flex items-center gap-1.5 font-mono text-foreground/70 tabular-nums transition-colors hover:text-foreground truncate"
              >
                #{ticketId}
                <Clipboard size={12} className={`shrink-0 ${copied ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground/30'}`} />
              </button>
            </div>
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-foreground/40 shrink-0">{t('admins')}</span>
              <span className="text-foreground/70 truncate text-end">{adminsInvolved}</span>
            </div>
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-foreground/40 shrink-0">{t('created')}</span>
              <span className="text-foreground/70 tabular-nums truncate text-end">{createdDate}</span>
            </div>
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-foreground/40 shrink-0">{t('updated')}</span>
              <span className="text-foreground/70 tabular-nums truncate text-end">{relativeUpdated}</span>
            </div>
          </div>

          {!hideActions && (
            <TicketActionButtons
              replyAllowed={replyAllowed}
              status={status}
              statusBusy={statusBusy}
              statusDone={statusDone}
              onResolve={onResolve}
              onReopen={onReopen}
              layout="sidebar"
            />
          )}

        </div>
      </div>
    </aside>
  );
}
