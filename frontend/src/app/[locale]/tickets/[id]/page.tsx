'use client';

import React, { useEffect, useRef, useState } from "react";
import { useParams } from "@/i18n/routing";
import { useTranslations, useFormatter } from 'next-intl';
import { useToast } from '@/components/ui/ToastProvider';

import {
  TicketDetailConversation,
  TicketDetailComposer,
  TicketDetailPanel,
  TicketDetailSkeleton,
} from '@/components/tickets/detail';
import { TicketDetailErrorView } from '@/components/tickets/detail/TicketDetailErrorView';
import { TicketActionButtons } from '@/components/tickets/detail/TicketActionButtons';
import { Drawer } from '@/components/ui/Drawer';
import { MoreVertical } from 'lucide-react';
import { EditServerDrawer } from '@/components/server/EditServerDrawer';

import { Priority } from '@/components/tickets/types';
import { shortId } from '@/components/tickets/utils';
import { useTicketDetail } from '@/hooks/tickets';
import { isStaffOrAdmin } from '@/utils/roles';

export default function TicketDetailPage() {
  const format = useFormatter();
  const t = useTranslations('Tickets');
  const tCommon = useTranslations('Common');
  const { showError, showSuccess } = useToast();
  const { id } = useParams() as { id: string };

  const {
    ticket,
    messages,
    loading,
    error,
    hasMore,
    loadingMore,
    replying,
    statusBusy,
    loadMoreMessages,
    sendReply,
    updateStatus
  } = useTicketDetail(id);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [detailsDrawerOpen, setDetailsDrawerOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [editServerId, setEditServerId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [statusDone, setStatusDone] = useState<string | null>(null);

  const priorityMap: Record<string, { label: string; level: Priority }> = {
    low:    { label: t('priorities.low'), level: 'Low' },
    medium: { label: t('priorities.medium'), level: 'Medium' },
    high:   { label: t('priorities.high'), level: 'High' }
  };
  const priority = priorityMap[ticket?.priority || 'low'] || priorityMap.low;

  const scrollToBottom = (instant = false) => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: instant ? 'auto' : 'smooth',
      });
    }
  };

  const replyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusDoneTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastMessageIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (replyTimeoutRef.current) clearTimeout(replyTimeoutRef.current);
      if (statusDoneTimeoutRef.current) clearTimeout(statusDoneTimeoutRef.current);
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    const newestId = messages.length > 0 ? messages[messages.length - 1].id : null;
    if (newestId && newestId !== lastMessageIdRef.current && !loadingMore) {
      scrollToBottom(lastMessageIdRef.current === null);
    }
    lastMessageIdRef.current = newestId;
  }, [messages, loadingMore]);

  const handleSendReply = async () => {
    if (!replyText.trim() || replying || replyText.length > 5000) return;
    const { ok, error: err } = await sendReply(replyText);
    if (ok) {
      setReplyText('');
      if (replyTimeoutRef.current) clearTimeout(replyTimeoutRef.current);
      replyTimeoutRef.current = setTimeout(() => scrollToBottom(true), 0);
    } else if (err) {
      showError(err);
    }
  };

  const handleUpdateStatus = async (action: 'resolved' | 'reopen') => {
    setStatusDone(null);
    const { ok, error: err } = await updateStatus(action);
    if (ok) {
      const successMsg = action === 'resolved' ? t('ticketResolved') : t('ticketReopened');
      showSuccess(successMsg);
      setStatusDone(action);
      if (statusDoneTimeoutRef.current) clearTimeout(statusDoneTimeoutRef.current);
      statusDoneTimeoutRef.current = setTimeout(() => setStatusDone(null), 2000);
    } else {
      showError(err || (action === 'resolved' ? t('failedToResolve') : t('failedToReopen')));
    }
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(shortId(id));
      setCopied(true);
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSendReply(); }
  };

  if (loading) return <TicketDetailSkeleton />;
  
  if (error || !ticket) {
    return <TicketDetailErrorView error={error} />;
  }

  const status       = ticket.status;
  const replyAllowed = status === 'open' || status === 'pending';
  const username     = ticket.user?.username || ticket.user?.email || tCommon('deletedUser');
  const createdDate  = format.dateTime(new Date(ticket.createdAt), {
    day: '2-digit', month: '2-digit', year: 'numeric',
  });

  const adminsInvolved = Array.from(new Set(
    messages
      .filter(m => (isStaffOrAdmin(m.authorRole) || m.isAdmin))
      .map(m => {
        const authorObj = m.author || (typeof m.userId === 'object' ? m.userId : null);
        return authorObj?.username || authorObj?.email || (m.author === null ? tCommon('deletedUser') : t('supportStaff'));
      })
  ));
  const adminsText = adminsInvolved.length > 0 ? adminsInvolved.join(", ") : t('noneYet');

  const sharedPanelProps = {
    ticketId: shortId(ticket.id),
    status,
    category: ticket.category || t('general'),
    priority: priority.level,
    createdDate,
    updatedAt: ticket.updatedAt,
    replyAllowed,
    statusBusy,
    statusDone: statusDone as 'resolved' | 'reopen' | null,
    copied,
    adminsInvolved: adminsText,
    onResolve: () => handleUpdateStatus('resolved'),
    onReopen: () => handleUpdateStatus('reopen'),
    onCopyId: copyId,
  };

  return (
    <div className="relative flex-1 min-h-0 bg-background">
      <div className="absolute inset-0 flex flex-col overflow-hidden px-4 pt-4 sm:px-6 sm:pt-6">
        <div className="flex h-full min-h-0 flex-col space-y-4 sm:space-y-6">
          
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-foreground/[0.06] pb-4 sm:pb-6">
            <div className="min-w-0">
              <h1 className="break-words text-xl font-bold tracking-tight text-[#FF5722] sm:text-2xl">{ticket.title}</h1>
              <p className="mt-1 text-sm tabular-nums text-fg-dim">{t('ticketId')}{shortId(ticket.id)}</p>
            </div>
            <button
              type="button"
              onClick={() => setDetailsDrawerOpen(true)}
              aria-label={t('overview')}
              title={t('overview')}
              className="lg:hidden inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-dim transition-colors hover:text-foreground"
            >
              <MoreVertical size={16} />
            </button>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-6 lg:flex-row lg:gap-8 items-stretch">
          
          <div className="flex min-h-0 w-full flex-1 flex-col min-w-0">
            <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
              
              <div 
                ref={scrollContainerRef} 
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-0 py-3 sm:p-6"
              >
                <TicketDetailConversation
                  messages={messages}
                  username={username}
                  hasMore={hasMore}
                  isLoadingMore={loadingMore}
                  onLoadMore={loadMoreMessages}
                  onServerMentionClick={(id) => setEditServerId(id)}
                />
              </div>
              
              <div className="w-full shrink-0 px-0 pb-4 pt-2 sm:px-6 sm:pb-3 lg:pt-0">
                <TicketDetailComposer
                  status={status}
                  replyText={replyText}
                  replying={replying}
                  statusBusy={statusBusy}
                  onTextChange={setReplyText}
                  onSend={() => void handleSendReply()}
                  onKeyDown={handleKeyDown}
                  onReopen={() => handleUpdateStatus('reopen')}
                />
              </div>
            </div>
          </div>
          
          <div className="hidden lg:block lg:w-[320px] xl:w-[380px] shrink-0 overflow-y-auto min-h-0 pe-2">
            <TicketDetailPanel {...sharedPanelProps} />
          </div>
        </div>

      </div>

      <Drawer
        isOpen={detailsDrawerOpen}
        onClose={() => setDetailsDrawerOpen(false)}
        title={t('overview')}
        subtitle={`${t('ticketId')}${shortId(ticket.id)}`}
        footer={
          replyAllowed || status === 'resolved' ? (
            <TicketActionButtons
              replyAllowed={replyAllowed}
              status={status}
              statusBusy={statusBusy}
              statusDone={statusDone as 'resolved' | 'reopen' | null}
              onResolve={() => void handleUpdateStatus('resolved')}
              onReopen={() => void handleUpdateStatus('reopen')}
              layout="footer"
            />
          ) : undefined
        }
      >
        <TicketDetailPanel {...sharedPanelProps} hideActions={true} />
      </Drawer>

      <EditServerDrawer
        isOpen={Boolean(editServerId)}
        serverId={editServerId || ''}
        onClose={() => setEditServerId(null)}
      />
    </div>
    </div>
  );
}
