"use client";

import React, { useEffect, useState, useRef } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import dynamic from "next/dynamic";
import TicketsHeader from "@/components/tickets/TicketsHeader";
import { TicketNavSidebar } from "@/components/tickets/TicketNavSidebar";
import { AdminTicketItem } from "@/components/admin/tickets";
import AdminTicketsSkeleton from "@/components/skeletons/tickets/AdminTicketsSkeleton";
import { TicketPagination } from "@/components/tickets/TicketPagination";
import { TicketToolbar } from "@/components/tickets/TicketToolbar";
import { MessageSquare, RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState, DashboardButton, ErrorDescription } from "@/components/ui/ErrorState";
import { useAdminTickets } from "@/hooks/admin/tickets";
import { useTranslations } from "next-intl";

const TicketSettings = dynamic(
  () => import("@/components/admin/tickets").then((mod) => mod.TicketSettings),
  { ssr: false }
);

const PAGE_SIZE = 25;

export default function AdminTicketsPage() {
  const t = useTranslations('AdminTickets');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const { showError } = useToast();

  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [catFilter, setCatFilter] = useState("");
  const [sortBy, setSortBy] = useState("updated_desc");
  const [page, setPage] = useState(1);
  const [showSettings, setShowSettings] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedQRef = useRef(debouncedQ);
  useEffect(() => {
    debouncedQRef.current = debouncedQ;
  }, [debouncedQ]);
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (debouncedQRef.current !== q) {
        setDebouncedQ(q);
        setPage(1);
      }
    }, 400);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [q]);

  const {
    tickets,
    total,
    loading,
    error,
    categories,
    counts,
    countsLoading,
    handleTicketAction,
    refreshCategories
  } = useAdminTickets(activeTab, catFilter, sortBy, debouncedQ, page, PAGE_SIZE);

  useEffect(() => {
    if (error) showError(tErrorBackend.has(error) ? tErrorBackend(error) : error);
  }, [error, showError, tErrorBackend]);

  if (error) {
    return (
      <ErrorState
        fullScreen={false}
        header={<React.Fragment />}
        showFooter={false}
        icon={<MessageSquare strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />}
        kicker={t("load_error")}
        title={t("failed_to_load")}
        errorString={tErrorBackend.has(error) ? tErrorBackend(error) : error}
        description={<ErrorDescription error={error} topic={tCommon("tickets")} />}
        buttons={
          <>
            <button
              onClick={() => window.location.reload()}
              className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
            >
              <RefreshCw className="w-[14px] h-[14px]" />
              {tCommon("retry")}
            </button>
            <DashboardButton variant="secondary" />
          </>
        }
      />
    );
  }

  const getTabTitle = () => {
    if (activeTab === 'all') return t("all_tickets");
    if (activeTab === 'open') return t("open_tickets_title");
    if (activeTab === 'pending') return t("pending_tickets_title");
    if (activeTab === 'resolved') return t("resolved_tickets_title");
    if (activeTab === 'closed') return t("closed_tickets_title");
    if (activeTab === 'deleted') return t("deleted_tickets_title");
    return t("all_tickets");
  };

  const getTabDescription = () => {
    if (activeTab === 'all') return t("all_tickets_desc");
    if (activeTab === 'open') return t("open_tickets_desc");
    if (activeTab === 'pending') return t("pending_tickets_desc");
    if (activeTab === 'resolved') return t("resolved_tickets_desc");
    if (activeTab === 'closed') return t("closed_tickets_desc");
    if (activeTab === 'deleted') return t("deleted_tickets_desc");
    return "";
  };

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans">
      <div className="flex flex-col h-full space-y-6">
        <header>
          <TicketsHeader title={t('supportTickets')} description={t('manageAllUserTickets')} />
        </header>

        <div className="flex flex-col lg:flex-row gap-8 items-start">
          <TicketNavSidebar
            activeStatus={activeTab}
            onStatusChange={v => { setActiveTab(v); setPage(1); }}
            counts={counts}
            loading={countsLoading}
            onOpenSettings={() => setShowSettings(true)}
            showDeleted={true}
          />

          <div className="flex-1 min-w-0 w-full">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-foreground capitalize">
                {getTabTitle()}
              </h2>
              <p className="mt-0.5 text-xs text-fg-subtle">
                {getTabDescription()}
              </p>
            </div>

            <TicketToolbar
              query={q}
              placeholder={t("search_placeholder")}
              categories={categories}
              categoryValue={catFilter}
              sortValue={sortBy}
              className="mb-4"
              onQueryChange={setQ}
              onCategoryChange={(cat) => { setCatFilter(cat); setPage(1); }}
              onSortChange={(val) => { setSortBy(val); setPage(1); }}
            />

            <div className="border-0 p-0">
              {loading ? (
                <AdminTicketsSkeleton />
              ) : tickets.length === 0 ? (
                <EmptyState icon={MessageSquare} title={t("no_tickets_found")} />
              ) : (
                <div>
                  <div className="hidden gap-4 lg:grid lg:grid-cols-[1fr_1.5fr_1fr_1fr_100px_80px_120px] border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/30">
                    <span>{tCommon("ticket")}</span>
                    <span>{tCommon("user")}</span>
                    <span>{tCommon("category")}</span>
                    <span>{tCommon("updated")}</span>
                    <span>{tCommon("status")}</span>
                    <span>{tCommon("priority")}</span>
                    <span className="text-right">{t("actions")}</span>
                  </div>

                  <div className="divide-y divide-line">
                    {tickets.map(tData => (
                      <AdminTicketItem key={tData.id} t={tData} onAction={async (action, id) => {
                        try {
                          await handleTicketAction(action, id);
                        } catch (err: unknown) {
                          const msg = err instanceof Error ? err.message : tCommon("error");
                          showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : msg);
                        }
                      }} />
                    ))}
                  </div>

                  <TicketPagination
                    page={page}
                    pageSize={PAGE_SIZE}
                    totalItems={total}
                    onPageChange={setPage}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {showSettings && (
          <TicketSettings
            onClose={() => setShowSettings(false)}
            onSaved={() => {
              void refreshCategories();
            }}
          />
        )}
      </div>
    </div>
  );
}

