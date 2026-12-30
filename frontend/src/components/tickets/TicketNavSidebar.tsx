'use client';

import React from 'react';
import {
  CheckCircle2, Clock3, Inbox, Trash2, Ticket, MailOpen, Settings
} from 'lucide-react';
import { useTranslations } from 'next-intl';

interface Counts {
  all: number;
  open: number;
  pending: number;
  resolved: number;
  closed: number;
  deleted: number;
}

export function TicketNavSidebar({
  activeStatus,
  onStatusChange,
  counts,
  loading,
  onOpenSettings,
  showDeleted,
}: {
  activeStatus: string;
  onStatusChange: (v: string) => void;
  counts: Counts;
  loading?: boolean;
  onOpenSettings?: () => void;
  showDeleted?: boolean;
}) {
  const t = useTranslations('Tickets');
  const tCommon = useTranslations('Common');
  const shouldShowDeleted = showDeleted ?? Boolean(onOpenSettings);

  return (
    <aside className="w-full lg:w-48 shrink-0 pt-1">
      <div className="lg:sticky lg:top-6 flex flex-col gap-3 lg:gap-6">
        <div>
          <p className="mb-2 lg:mb-3 text-[11px] font-medium uppercase tracking-widest text-fg-faint">{t('ticketsTitle')}</p>
          <nav className="flex flex-row overflow-x-auto gap-1 pb-1.5 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-0.5 lg:overflow-visible lg:pb-0 lg:pe-1">
            <NavItem icon={Inbox} label={t('allTickets')} count={counts.all} active={activeStatus === 'all'} loading={loading} onClick={() => onStatusChange('all')} />
            <NavItem icon={MailOpen} label={t('open')} count={counts.open} active={activeStatus === 'open'} loading={loading} onClick={() => onStatusChange('open')} />
            <NavItem icon={Clock3} label={tCommon('pending')} count={counts.pending} active={activeStatus === 'pending'} loading={loading} onClick={() => onStatusChange('pending')} />
            <NavItem icon={CheckCircle2} label={t('resolved')} count={counts.resolved} active={activeStatus === 'resolved'} loading={loading} onClick={() => onStatusChange('resolved')} />
            <NavItem icon={Ticket} label={t('closed')} count={counts.closed} active={activeStatus === 'closed'} loading={loading} onClick={() => onStatusChange('closed')} />
            {shouldShowDeleted && (
              <NavItem icon={Trash2} label={t('deleted')} count={counts.deleted} active={activeStatus === 'deleted'} loading={loading} onClick={() => onStatusChange('deleted')} />
            )}
            {onOpenSettings && (
              <>
                <div className="mx-1 my-1 w-px shrink-0 bg-line-card lg:hidden" aria-hidden="true" />
                <div className="shrink-0 lg:hidden">
                  <NavItem
                    icon={Settings}
                    label={t('ticketSettings')}
                    count={null}
                    active={false}
                    loading={false}
                    onClick={onOpenSettings}
                  />
                </div>
              </>
            )}
          </nav>
        </div>

        {onOpenSettings && (
          <div className="hidden lg:block">
            <p className="mb-3 text-[11px] font-medium uppercase tracking-widest text-fg-faint">{t('management')}</p>
            <nav className="space-y-0.5 pe-1">
              <NavItem 
                icon={Settings} 
                label={t('ticketSettings')} 
                count={null} 
                active={false} 
                loading={false}
                onClick={onOpenSettings} 
              />
            </nav>
          </div>
        )}
      </div>
    </aside>
  );
}



type NavIconComponent = React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }> | React.ComponentType;

export function NavItem({ icon: Icon, label, count, active, loading, onClick }: {
  icon: NavIconComponent; label: string; count: number | null; active: boolean; loading?: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex shrink-0 whitespace-nowrap lg:w-full lg:shrink items-center gap-2 lg:gap-3 rounded-lg py-2 px-2.5 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30 ${
        active
          ? 'bg-foreground/10 text-foreground'
          : 'text-fg-dim hover:bg-foreground/5 hover:text-fg-body'
      }`}
    >
      {typeof Icon === 'function' && Icon.length === 0
        ? <span className="shrink-0 flex items-center justify-center w-[17px] h-[17px]"><Icon /></span>
        : <Icon size={17} strokeWidth={1.75} className="shrink-0" />
      }
      <span className="lg:flex-1 truncate">{label}</span>
      {count !== null && (
        loading ? (
          <span className="w-3.5 h-3.5 bg-foreground/10 rounded animate-pulse" />
        ) : (
          <span className={`text-[11px] font-mono tabular-nums ${active ? 'text-foreground/70' : 'text-fg-dim'}`}>{count}</span>
        )
      )}
    </button>
  );
}
