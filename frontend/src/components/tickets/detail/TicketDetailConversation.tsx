import { downloadInvoicePdf } from "@/utils/invoiceDownload";
import React, { useEffect, useRef } from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import { useToast } from "@/components/ui/ToastProvider";
import { TicketMessage } from '../types';
import { formatRelative } from '../utils';
import { Loader2 } from 'lucide-react';
import { RankBadge } from "@/components/ui/RankBadge";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { isStaffOrAdmin } from "@/utils/roles";

interface TicketDetailConversationProps {
  messages:       TicketMessage[];
  username:       string;
  hasMore?:       boolean;
  isLoadingMore?: boolean;
  onLoadMore?:    () => void;
  viewerRole?:    'user' | 'staff' | 'admin';
  onServerMentionClick?: (serverId: string) => void;
}

export function TicketDetailConversation({
  messages,
  username,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  viewerRole = 'user',
  onServerMentionClick,
}: TicketDetailConversationProps) {
  const t = useTranslations('Tickets');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const topRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const initialScrolledRef = useRef(false);

  React.useLayoutEffect(() => {
    if (!initialScrolledRef.current && messages.length > 0) {
      if (bottomRef.current) {
        bottomRef.current.scrollIntoView({ block: 'end' });
      }
      initialScrolledRef.current = true;
    }
  }, [messages]);

  useEffect(() => {
    if (!hasMore || !onLoadMore) return;

    let observer: IntersectionObserver | null = null;
    const timer = setTimeout(() => {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting && !isLoadingMore && initialScrolledRef.current) {
            onLoadMore();
          }
        },
        { root: null, rootMargin: '100px', threshold: 0.1 }
      );
      if (topRef.current) observer.observe(topRef.current);
    }, 150);

    return () => {
      clearTimeout(timer);
      if (observer) observer.disconnect();
    };
  }, [hasMore, isLoadingMore, onLoadMore]);

  const uniqueMessages = React.useMemo(() => {
    const seen = new Set<string>();
    return messages.filter((m, idx) => {
      const key = m.id || `msg-${idx}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [messages]);

  return (
    <div className="mb-4">
      {hasMore && (
        <div ref={topRef} className="flex justify-center py-4">
          {isLoadingMore && <Loader2 size={16} className="animate-spin text-foreground/30" />}
        </div>
      )}

      <div className="flex flex-col gap-6">
        {!hasMore && uniqueMessages.length === 0 && (
          <p className="py-8 text-center text-sm font-medium text-fg-dim">{t('noMessages')}</p>
        )}
        {uniqueMessages.map((msg, i) => {
          const authorRole: 'user' | 'staff' | 'admin' =
            msg.authorRole === 'admin'
              ? 'admin'
              : msg.authorRole === 'staff'
                ? 'staff'
                : msg.isAdmin
                  ? 'admin'
                  : 'user';
          const isTeamMember = isStaffOrAdmin(authorRole);
          const isMine = isStaffOrAdmin(viewerRole) ? isTeamMember : authorRole === 'user';

          const authorObj = msg.author || (typeof msg.userId === 'object' ? msg.userId : null);
          const authorName = authorObj?.username || authorObj?.email || null;
          const author = authorName || (isTeamMember ? t('supportStaff') : ((msg.author === null || msg.userId === null) ? tCommon('deletedUser') : username));

          const isInternal = msg.internal || msg.isInternal || false;
          const avatarUrl = authorObj?.profilePicture || null;

          const msgDate = format.dateTime(new Date(msg.createdAt), { day: '2-digit', month: '2-digit', year: 'numeric' });
          const prevMsgDate = i > 0 ? format.dateTime(new Date(uniqueMessages[i-1].createdAt), { day: '2-digit', month: '2-digit', year: 'numeric' }) : null;
          const showDateDivider = msgDate !== prevMsgDate;

          const relativeTimestamp = (() => {
            try {
              return format.relativeTime(new Date(msg.createdAt), { now: new Date() });
            } catch {
              return formatRelative(msg.createdAt);
            }
          })();

          return (
            <React.Fragment key={msg.id || `msg-${i}`}>
              {showDateDivider && (
                <div className="my-2 flex justify-center">
                  <span className="text-xs font-semibold text-foreground/40">{msgDate}</span>
                </div>
              )}
              <MessageBubble
                author={author}
                authorRole={authorRole}
                isMine={isMine}
                isInternal={isInternal}
                text={msg.body || msg.message || ''}
                time={relativeTimestamp}
                avatarUrl={avatarUrl}
                viewerRole={viewerRole}
                onServerMentionClick={onServerMentionClick}
              />
            </React.Fragment>
          );
        })}
        <div ref={bottomRef} className="h-0 w-0 pointer-events-none" />
      </div>
    </div>
  );
}

function MessageBubble({
  author, authorRole, isMine, isInternal, text, time, avatarUrl, viewerRole, onServerMentionClick
}: {
  author: string; authorRole: 'user' | 'staff' | 'admin'; isMine: boolean; isInternal: boolean; text: string; time: string; avatarUrl?: string | null; viewerRole: 'admin' | 'staff' | 'user'; onServerMentionClick?: (serverId: string) => void;
}) {
  const isTeamMember = isStaffOrAdmin(authorRole);
  return (
    <div className={`flex w-full min-w-0 ${isMine ? 'justify-end' : 'justify-start'}`}>
      <div className={`flex max-w-[90%] sm:max-w-[80%] min-w-0 flex-col ${isMine ? 'items-end' : 'items-start'}`}>

        <div className={`mb-1.5 flex max-w-full min-w-0 items-center gap-2 sm:gap-2.5 ${isMine ? 'flex-row-reverse' : ''}`}>
          <UserAvatar
            src={avatarUrl}
            username={author}
            size="md"
            rounded="full"
          />

          <div className={`flex min-w-0 items-center gap-1.5 sm:gap-2 ${isMine ? 'flex-row-reverse' : ''}`}>
            {isTeamMember && (
              <RankBadge rank={authorRole} />
            )}

            {isTeamMember && <span className="h-1 w-1 shrink-0 rounded-full bg-foreground/20" />}

            <span className="truncate text-xs sm:text-sm font-medium text-foreground/60">{author}</span>
          </div>
        </div>

        <div className={`rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-[13px] sm:text-[14px] leading-relaxed min-w-0 max-w-full ${
          isInternal
            ? `${isMine ? 'rounded-se-sm' : 'rounded-ss-sm'} bg-amber-50 border border-amber-200 text-amber-950 dark:bg-yellow-900/30 dark:border-yellow-700/30 dark:text-yellow-100`
            : isMine
              ? 'rounded-se-sm bg-surface-3 text-fg-secondary'
              : 'rounded-ss-sm bg-surface-3 text-fg-secondary'
        }`}>
          <div className={`text-[13px] sm:text-sm leading-[1.6] ${isInternal ? 'text-amber-900 dark:text-yellow-100/90' : 'text-foreground/80'}`}>
            <RichText text={text} viewerRole={viewerRole} onServerMentionClick={onServerMentionClick} />
          </div>
        </div>

        <div className={`mt-1.5 flex items-center gap-2 ${isMine ? 'justify-end' : ''}`}>
          <span className="text-[11px] sm:text-xs text-foreground/30 shrink-0 tabular-nums">{time}</span>
        </div>
      </div>
    </div>
  );
}

function RichText({ text, viewerRole, onServerMentionClick }: { text: string; viewerRole: 'admin' | 'staff' | 'user'; onServerMentionClick?: (serverId: string) => void; }) {
  const regex = /\[@(server|invoice):([a-zA-Z0-9_-]+):([^\]]+)\]/g;

  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }

    const type = match[1];
    const id = match[2];
    const name = match[3];

    parts.push(
      <MentionPill key={match.index} type={type as 'server'|'invoice'} id={id} name={name} viewerRole={viewerRole} onServerMentionClick={onServerMentionClick} />
    );

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }

  return <span className="whitespace-pre-wrap break-words">{parts.length > 0 ? parts : text}</span>;
}

function MentionPill({ type, id, name, viewerRole, onServerMentionClick }: { type: 'server'|'invoice'; id: string; name: string; viewerRole: 'admin'|'staff'|'user'; onServerMentionClick?: (serverId: string) => void; }) {
  const [downloading, setDownloading] = React.useState(false);
  const { showError } = useToast();
  const t = useTranslations('Tickets');
  const tErrorBackend = useTranslations('BackendErrors');
  const tCommon = useTranslations('Common');

  const handleClick = async () => {
    if (type === 'server') {
      if (onServerMentionClick) {
        onServerMentionClick(id);
      } else {
        const url = isStaffOrAdmin(viewerRole) ? `/admin/servers/${encodeURIComponent(id)}` : '/dashboard';
        const win = window.open(url, '_blank', 'noopener,noreferrer');
        if (win) win.opener = null;
      }
    } else if (type === 'invoice') {
      try {
        setDownloading(true);
        await downloadInvoicePdf(id, isStaffOrAdmin(viewerRole));
      } catch (err) {
        console.error('Invoice download failed:', err);
        showError(tErrorBackend.has('ERR_INVOICE_FAILED') ? tErrorBackend('ERR_INVOICE_FAILED') : tCommon('error'));
      } finally {
        setDownloading(false);
      }
    }
  };

  const Icon = type === 'server' ? (
    <svg className="w-3.5 h-3.5 me-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><rect x="2" y="2" width="20" height="8" rx="2" ry="2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></rect><rect x="2" y="14" width="20" height="8" rx="2" ry="2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></rect><line x1="6" y1="6" x2="6.01" y2="6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></line><line x1="6" y1="18" x2="6.01" y2="18" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></line></svg>
  ) : (
    <svg className="w-3.5 h-3.5 me-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
  );

  return (
    <button
      type="button"
      disabled={downloading}
      onClick={handleClick}
      className={`inline-flex max-w-full items-center cursor-pointer align-middle font-medium mx-0.5 break-all transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] ${
        type === 'server'
          ? 'text-[#FF5722] hover:text-[#ff7448]'
          : 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300'
      } ${downloading ? 'opacity-50 cursor-wait' : ''}`}
      title={type === 'server' ? t('viewServer') : t('downloadInvoice')}
    >
      {downloading ? (
        <Loader2 size={14} className="animate-spin me-1" />
      ) : Icon}
      {name}
    </button>
  );
}
