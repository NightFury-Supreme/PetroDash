"use client";

import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { shortId } from "@/components/tickets/utils";
import { useTranslations, useFormatter } from 'next-intl';
import { AdminTicketActionButtons } from './AdminTicketActionButtons';

interface AdminTicketDetailSidebarProps {
  ticket: {
    id: string;
    title: string;
    status: string;
    priority: string;
    category?: string;
    createdAt: string;
    updatedAt: string;
    deletedByUser?: boolean;
    user?: { username?: string; email?: string } | null;
  };
  username: string;
  adminsText: string;
  actionBusy: string | null;
  actionDone: string | null;
  onUpdateStatus: (status: string, key: string) => void;
  onUpdatePriority: (priority: string) => void;
  onAction: (action: "close" | "resolve" | "delete" | "restore" | "reopen") => void;
  hideActions?: boolean;
}

export function AdminTicketDetailSidebar({
  ticket,
  username,
  adminsText,
  actionBusy,
  actionDone,
  onUpdateStatus,
  onUpdatePriority,
  onAction,
  hideActions = false,
}: AdminTicketDetailSidebarProps) {
  const t = useTranslations('AdminTickets');
  const format = useFormatter();

  const createdDate = format.dateTime(new Date(ticket.createdAt), {
    day: "numeric", month: "short", year: "numeric",
  });
  
  return (
    <aside className="flex w-full flex-col bg-background p-0 sm:p-2 lg:p-4">
      <div>
        <h3 className="mb-4 sm:mb-5 text-sm font-semibold text-foreground/90">{t('overview')}</h3>
        <div className="flex flex-col gap-5">

          <div className="grid grid-cols-2 lg:grid-cols-1 gap-3 lg:gap-5 border-b border-foreground/[0.06] pb-4">
            <div className="min-w-0 lg:border-b lg:border-foreground/[0.06] lg:pb-4">
              <span className="text-xs sm:text-sm font-medium text-foreground/50 mb-2 lg:mb-3 block">{t('priority')}</span>
              <SelectDropdown
                value={ticket.priority || "low"}
                options={[
                  { label: t('priorityLow'),    value: "low"    },
                  { label: t('priorityMedium'), value: "medium" },
                  { label: t('priorityHigh'),   value: "high"   },
                ]}
                onChange={onUpdatePriority}
                disabled={actionBusy === "priority"}
                className="w-full"
              />
            </div>

            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-medium text-foreground/50 mb-2 lg:mb-3 block">{t('status')}</span>
              <SelectDropdown
                value={ticket.status || "open"}
                options={[
                  { label: t('statusOpen'),     value: "open"     },
                  { label: t('statusPending'),  value: "pending"  },
                  { label: t('statusResolved'), value: "resolved" },
                  { label: t('statusClosed'),   value: "closed"   },
                ]}
                onChange={(v) => onUpdateStatus(v, "status-dropdown")}
                disabled={actionBusy === "status-dropdown"}
                className="w-full"
              />
            </div>
          </div>

          <div className="border-b border-foreground/[0.06] pb-4 flex flex-col gap-3">
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-foreground/40 shrink-0">{t('category')}</span>
              <span className="text-foreground/70 capitalize truncate text-end">{ticket.category || t('general')}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-foreground/40 shrink-0">{t('ticketId')}</span>
              <span className="font-mono text-foreground/70 tabular-nums truncate">#{shortId(ticket.id)}</span>
            </div>
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-foreground/40 shrink-0">{t('user')}</span>
              <span className="text-foreground/70 truncate text-end">{username}</span>
            </div>
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-foreground/40 shrink-0">{t('admins')}</span>
              <span className="text-foreground/70 truncate text-end">{adminsText}</span>
            </div>
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-foreground/40 shrink-0">{t('created')}</span>
              <span className="text-foreground/70 tabular-nums truncate text-end">{createdDate}</span>
            </div>
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-foreground/40 shrink-0">{t('updated')}</span>
              <span className="text-foreground/70 tabular-nums truncate text-end">
                {format.dateTime(new Date(ticket.updatedAt), { day: "numeric", month: "short", year: "numeric" })}
              </span>
            </div>
          </div>

          {!hideActions && (
            <AdminTicketActionButtons
              deletedByUser={ticket.deletedByUser}
              status={ticket.status}
              actionBusy={actionBusy}
              actionDone={actionDone}
              onAction={onAction}
              layout="sidebar"
            />
          )}

          {ticket.deletedByUser && (
            <div className="rounded-lg border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-600 dark:text-red-400">
              {t('deletedByUserWarning')}
            </div>
          )}

        </div>
      </div>
    </aside>
  );
}
