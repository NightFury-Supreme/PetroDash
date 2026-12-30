"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useRouter } from "@/i18n/routing";
import { useToast } from "@/components/ui/ToastProvider";
import { useTranslations } from "next-intl";
import { TicketDetailConversation } from "@/components/tickets/detail/TicketDetailConversation";
import {
  AdminTicketComposer,
  AdminTicketDetailSidebar,
  AdminTicketErrorView,
} from "@/components/admin/tickets";
import { AdminTicketDetailSkeleton } from "@/components/skeletons/admin/tickets";
import { shortId } from "@/components/tickets/utils";
import { useAdminTicketDetail } from "@/hooks/admin/tickets";
import { AdminTicketActionButtons } from "@/components/admin/tickets/AdminTicketActionButtons";
import { Drawer } from "@/components/ui/Drawer";
import { MoreVertical } from "lucide-react";
import { useCurrentUserRole } from "@/hooks/auth/useCurrentUserRole";
import { isStaffOrAdmin } from "@/utils/roles";
import { AdminEditServerDrawer } from "@/components/admin/servers/AdminEditServerDrawer";

export default function AdminTicketDetailPage() {
  const router = useRouter();
  const t = useTranslations("AdminTickets");
  const tCommon = useTranslations("Common");
  const tErrorBackend = useTranslations("BackendErrors");
  const { showError, showSuccess } = useToast();
  const { isAdmin } = useCurrentUserRole();
  const { id } = useParams() as { id: string };

  const [replyText, setReplyText] = useState("");
  const [internal, setInternal] = useState(false);
  const [replying, setReplying] = useState(false);
  const [editServerId, setEditServerId] = useState<string | null>(null);
  const [detailsDrawerOpen, setDetailsDrawerOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionDone, setActionDone] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const actionDoneTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (actionDoneTimeoutRef.current) clearTimeout(actionDoneTimeoutRef.current);
    };
  }, []);

  const scrollToBottom = useCallback((force = false) => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    if (force || scrollHeight - scrollTop - clientHeight < 150) {
      scrollContainerRef.current.scrollTop = scrollHeight;
    }
  }, []);

  const {
    ticket,
    messages,
    loading,
    error,
    hasMore,
    loadingMore,
    loadMoreMessages,
    updateStatus,
    updatePriority,
    handleActionAPI,
    sendReplyAPI,
  } = useAdminTicketDetail(id, undefined, scrollToBottom, () => router.push("/admin/tickets"));

  const handleLoadMore = useCallback(() => loadMoreMessages(scrollContainerRef), [loadMoreMessages]);

  React.useLayoutEffect(() => {
    if (!loading && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [loading]);

  const scheduleActionReset = useCallback(() => {
    if (actionDoneTimeoutRef.current) clearTimeout(actionDoneTimeoutRef.current);
    actionDoneTimeoutRef.current = setTimeout(() => setActionDone(null), 2000);
  }, []);

  const showErrorCode = useCallback((e: unknown) => {
    const msg = e instanceof Error ? e.message : tCommon("error");
    showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : msg);
  }, [showError, tCommon, tErrorBackend]);

  const sendReply = async () => {
    const text = replyText.trim();
    if (!text || replying || replyText.length > 5000) return;
    setReplying(true);
    try {
      await sendReplyAPI(text, internal);
      setReplyText("");
    } catch (e: unknown) {
      showErrorCode(e);
    }
    setReplying(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendReply();
    }
  };

  const handleStatusChange = async (status: string, key: string) => {
    setActionBusy(key);
    setActionDone(null);
    try {
      await updateStatus(status);
      const labelMap: Record<string, string> = {
        open: t("statusOpen"),
        pending: t("statusPending"),
        resolved: t("statusResolved"),
        closed: t("statusClosed"),
      };
      showSuccess(t("ticket_marked_as", { status: labelMap[status] || status }));
      setActionDone(key);
      scheduleActionReset();
    } catch (e: unknown) {
      showErrorCode(e);
    }
    setActionBusy(null);
  };

  const handlePriorityChange = async (priority: string) => {
    setActionBusy("priority");
    setActionDone(null);
    try {
      await updatePriority(priority);
      const pMap: Record<string, string> = {
        low: t("priorityLow"),
        medium: t("priorityMedium"),
        high: t("priorityHigh"),
      };
      showSuccess(t("priority_set_to", { priority: pMap[priority] || priority }));
      setActionDone("priority");
      scheduleActionReset();
    } catch (e: unknown) {
      showErrorCode(e);
    }
    setActionBusy(null);
  };

  const handleAction = async (action: "close" | "resolve" | "delete" | "restore" | "reopen") => {
    if (action === "close") return handleStatusChange("closed", "close");
    if (action === "resolve") return handleStatusChange("resolved", "resolve");
    if (action === "reopen") return handleStatusChange("open", "reopen");
    setActionBusy(action);
    try {
      await handleActionAPI(action);
      if (action === "restore") {
        showSuccess(t("ticket_restored"));
        setActionDone("restore");
        scheduleActionReset();
      }
    } catch (e: unknown) {
      showErrorCode(e);
    }
    setActionBusy(null);
  };

  useEffect(() => {
    if (error) showError(tErrorBackend.has(error) ? tErrorBackend(error) : error);
  }, [error, showError, tErrorBackend]);

  if (loading) return <AdminTicketDetailSkeleton />;

  if (error || !ticket) {
    return <AdminTicketErrorView error={error} />;
  }

  const username = ticket.user?.username || ticket.user?.email || tCommon("deletedUser");
  const canSend = !ticket.deletedByUser;
  const staff = Array.from(new Set(
    messages.filter(m => isStaffOrAdmin(m.authorRole)).map(m => {
      const a = m.author || (typeof m.userId === "object" ? m.userId : null);
      return a?.username || a?.email || (m.author === null ? tCommon("deletedUser") : t("support_staff"));
    })
  ));
  const adminsText = staff.length > 0 ? staff.join(", ") : t("none_yet");

  const sharedSidebarProps = {
    ticket,
    username,
    adminsText,
    actionBusy,
    actionDone,
    onUpdateStatus: handleStatusChange,
    onUpdatePriority: handlePriorityChange,
    onAction: handleAction,
  };

  return (
    <div className="relative flex-1 min-h-0 bg-background">
      <div className="absolute inset-0 flex flex-col overflow-hidden px-4 pt-4 sm:px-6 sm:pt-6">
        <div className="flex h-full min-h-0 flex-col space-y-4 sm:space-y-6">
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-foreground/[0.06] pb-4 sm:pb-6">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="min-w-0 break-words text-xl font-bold tracking-tight text-[#FF5722] sm:text-2xl">{ticket.title}</h1>
                {ticket.deletedByUser && (
                  <span className="shrink-0 rounded border border-red-500/20 bg-red-500/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-500">
                    {t("deleted")}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm tabular-nums text-fg-dim">{t("ticket_number", { id: shortId(ticket.id) })}</p>
            </div>
            <button
              type="button"
              onClick={() => setDetailsDrawerOpen(true)}
              aria-label={t("overview")}
              title={t("overview")}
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
                    onLoadMore={handleLoadMore}
                    viewerRole={isAdmin ? "admin" : "staff"}
                    onServerMentionClick={(sid) => {
                      if (isAdmin) setEditServerId(sid);
                      else router.push(`/admin/servers/${encodeURIComponent(sid)}`);
                    }}
                  />
                </div>
                <div className="w-full shrink-0 px-0 pb-4 pt-2 sm:px-6 sm:pb-3 lg:pt-0">
                  <AdminTicketComposer
                    replyText={replyText}
                    replying={replying}
                    internal={internal}
                    canSend={canSend}
                    onTextChange={setReplyText}
                    onSend={() => void sendReply()}
                    onKeyDown={handleKeyDown}
                    onToggleInternal={() => setInternal((v) => !v)}
                  />
                </div>
              </div>
            </div>

            <div className="hidden lg:block lg:w-[320px] xl:w-[380px] shrink-0 overflow-y-auto min-h-0 pe-2">
              <AdminTicketDetailSidebar {...sharedSidebarProps} />
            </div>
          </div>
        </div>
      </div>

      <Drawer
        isOpen={detailsDrawerOpen}
        onClose={() => setDetailsDrawerOpen(false)}
        title={t("overview")}
        subtitle={t("ticket_number", { id: shortId(ticket.id) })}
        footer={
          <AdminTicketActionButtons
            deletedByUser={ticket.deletedByUser}
            status={ticket.status}
            actionBusy={actionBusy}
            actionDone={actionDone}
            onAction={handleAction}
            layout="footer"
          />
        }
      >
        <AdminTicketDetailSidebar {...sharedSidebarProps} hideActions={true} />
      </Drawer>

      {isAdmin && (
        <AdminEditServerDrawer
          isOpen={Boolean(editServerId)}
          serverId={editServerId || ""}
          onClose={() => setEditServerId(null)}
        />
      )}
    </div>
  );
}
