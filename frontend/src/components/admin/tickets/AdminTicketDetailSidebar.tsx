"use client";

import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { shortId } from "@/components/tickets/utils";
import { useTranslations, useFormatter } from 'next-intl';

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
    user?: { username?: string; email?: string };
  };
  username: string;
  adminsText: string;
  actionBusy: string | null;
  actionDone: string | null;
  onUpdateStatus: (status: string, key: string) => void;
  onUpdatePriority: (priority: string) => void;
  onAction: (action: "close" | "resolve" | "delete" | "restore" | "reopen") => void;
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
}: AdminTicketDetailSidebarProps) {
  const t = useTranslations('AdminTickets');
  const format = useFormatter();

  const createdDate = format.dateTime(new Date(ticket.createdAt), {
    day: "numeric", month: "short", year: "numeric",
  });
  
  return (
    <aside className="flex w-full flex-col bg-background p-2 sm:p-4">
      <div>
        <h3 className="mb-5 text-sm font-semibold text-foreground/90">{t('overview')}</h3>
        <div className="flex flex-col gap-5">

          <div className="border-b border-foreground/[0.06] pb-4">
            <span className="text-sm font-medium text-foreground/50 mb-3 block">{t('priority')}</span>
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

          <div className="border-b border-foreground/[0.06] pb-4">
            <span className="text-sm font-medium text-foreground/50 mb-3 block">{t('status')}</span>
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

          <div className="border-b border-foreground/[0.06] pb-4 flex flex-col gap-3">
            <div className="flex justify-between text-sm">
              <span className="text-foreground/40">{t('category')}</span>
              <span className="text-foreground/70 capitalize">{ticket.category || t('general')}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-foreground/40">{t('ticketId')}</span>
              <span className="font-mono text-foreground/70">#{shortId(ticket.id)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-foreground/40">{t('user')}</span>
              <span className="text-foreground/70">{username}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-foreground/40">{t('admins')}</span>
              <span className="text-foreground/70">{adminsText}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-foreground/40">{t('created')}</span>
              <span className="text-foreground/70">{createdDate}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-foreground/40">{t('updated')}</span>
              <span className="text-foreground/70">
                {format.dateTime(new Date(ticket.updatedAt), { day: "numeric", month: "short", year: "numeric" })}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {ticket.deletedByUser ? (
              <button
                onClick={() => onAction("restore")}
                disabled={!!actionBusy}
                className="w-full rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] px-3 py-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/[0.12] transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {actionBusy === "restore" ? (
                  <><span className="h-3 w-3 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" /> {t('restoring')}</>
                ) : actionDone === "restore" ? (
                  <><span className="text-emerald-600 dark:text-emerald-400">✓</span> {t('restored')}</>
                ) : t('restoreTicket')}
              </button>
            ) : (
              <>
                {(ticket.status === "closed" || ticket.status === "resolved") ? (
                  <button
                    onClick={() => onAction("reopen")}
                    disabled={!!actionBusy}
                    className="w-full rounded-lg border border-foreground/[0.08] bg-foreground/[0.03] px-3 py-2 text-xs font-semibold text-foreground/60 hover:bg-foreground/[0.07] transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {actionBusy === "reopen" ? (
                      <><span className="h-3 w-3 rounded-full border-2 border-foreground/50 border-t-transparent animate-spin" /> {t('reopening')}</>
                    ) : actionDone === "reopen" ? (
                      <><span className="text-emerald-600 dark:text-emerald-400">✓</span> {t('reopened')}</>
                    ) : t('reopenTicket')}
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => onAction("resolve")}
                      disabled={!!actionBusy}
                      className="w-full rounded-lg border border-[#FF5722]/25 bg-[#FF5722]/[0.06] px-3 py-2 text-xs font-semibold text-[#FF5722] hover:bg-[#FF5722]/[0.12] transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {actionBusy === "resolve" ? (
                        <><span className="h-3 w-3 rounded-full border-2 border-[#FF5722] border-t-transparent animate-spin" /> {t('resolving')}</>
                      ) : actionDone === "resolve" ? (
                        <><span className="text-emerald-600 dark:text-emerald-400">✓</span> {t('resolved')}</>
                      ) : t('resolveTicket')}
                    </button>
                    <button
                      onClick={() => onAction("close")}
                      disabled={!!actionBusy}
                      className="w-full rounded-lg border border-foreground/[0.08] bg-foreground/[0.03] px-3 py-2 text-xs font-semibold text-foreground/60 hover:bg-foreground/[0.07] transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {actionBusy === "close" ? (
                        <><span className="h-3 w-3 rounded-full border-2 border-foreground/50 border-t-transparent animate-spin" /> {t('closing')}</>
                      ) : actionDone === "close" ? (
                        <><span className="text-emerald-600 dark:text-emerald-400">✓</span> {t('closed')}</>
                      ) : t('closeTicket')}
                    </button>
                  </>
                )}
                <button
                  onClick={() => onAction("delete")}
                  disabled={!!actionBusy}
                  className="w-full rounded-lg border border-red-500/20 bg-red-500/[0.04] px-3 py-2 text-xs font-semibold text-red-500/70 hover:bg-red-500/[0.10] transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {actionBusy === "delete" ? (
                    <><span className="h-3 w-3 rounded-full border-2 border-red-500/70 border-t-transparent animate-spin" /> {t('deleting')}</>
                  ) : t('softDelete')}
                </button>
              </>
            )}
          </div>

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
