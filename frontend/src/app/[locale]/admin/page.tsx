"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { SideItem } from "@/components/profile";
import {
  Activity, CreditCard, HardDrive, MessageSquare, RefreshCw, Users,
} from "lucide-react";
import { useCurrency } from "@/hooks/useCurrency";
import { useTabQueryParam } from "@/hooks/useTabQueryParam";
import {
  AdminSkeleton,
  OverviewTabSkeleton,
  UsersTabSkeleton,
  InfrastructureTabSkeleton,
  RevenueTabSkeleton,
  SupportTabSkeleton,
} from "@/components/skeletons/admin";
import { useAdminDashboard } from "@/hooks/admin/dashboard";
import { useCurrentUserRole } from "@/hooks/auth/useCurrentUserRole";
import { useTranslations } from 'next-intl';
import { SelectDropdown, type SelectDropdownOption } from "@/components/ui/SelectDropdown";

const OverviewTab = dynamic(
  () => import("@/components/admin/dashboard/OverviewTab").then((mod) => mod.OverviewTab),
  { ssr: false, loading: () => <OverviewTabSkeleton /> }
);
const UsersTab = dynamic(
  () => import("@/components/admin/dashboard/UsersTab").then((mod) => mod.UsersTab),
  { ssr: false, loading: () => <UsersTabSkeleton /> }
);
const InfrastructureTab = dynamic(
  () => import("@/components/admin/dashboard/InfrastructureTab").then((mod) => mod.InfrastructureTab),
  { ssr: false, loading: () => <InfrastructureTabSkeleton /> }
);
const RevenueTab = dynamic(
  () => import("@/components/admin/dashboard/RevenueTab").then((mod) => mod.RevenueTab),
  { ssr: false, loading: () => <RevenueTabSkeleton /> }
);
const SupportTab = dynamic(
  () => import("@/components/admin/dashboard/SupportTab").then((mod) => mod.SupportTab),
  { ssr: false, loading: () => <SupportTabSkeleton /> }
);

type Tab = "overview" | "users" | "infrastructure" | "revenue" | "support";
type Range = "7D" | "14D" | "30D";

const ADMIN_DASHBOARD_TABS: readonly Tab[] = ["overview", "users", "infrastructure", "revenue", "support"];

const RANGE_OPTIONS: SelectDropdownOption<Range>[] = [
  { value: "7D", label: "7D" },
  { value: "14D", label: "14D" },
  { value: "30D", label: "30D" },
];

export default function AdminDashboard() {
  const t = useTranslations('admin.dashboard');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');

  const { currency } = useCurrency();
  const { isAdmin } = useCurrentUserRole();
  const [tab, setTab] = useTabQueryParam<Tab>(ADMIN_DASHBOARD_TABS, "overview");
  const [range, setRange] = useState<Range>("7D");
  const activeTab: Tab = !isAdmin && tab === "revenue" ? "overview" : tab;

  const { stats, error, refreshing, refresh } = useAdminDashboard(range);

  if (error) {
    const displayError = tErrorBackend.has(error) ? tErrorBackend(error) : error;
    return (
      <div className="p-4 sm:p-6 bg-background min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center justify-center p-8 bg-surface-4 border border-line-subtle rounded-xl max-w-md w-full text-center">
          <Activity size={32} className="text-red-500 mb-4 opacity-80" />
          <h2 className="text-foreground font-medium text-lg mb-2">{t('failedToLoad')}</h2>
          <p className="text-fg-dim text-sm mb-6">{displayError}</p>
          <button onClick={() => refresh(true)} className="bg-[#FF5722] hover:bg-[#F4511E] text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 mx-auto">
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} /> {tCommon('retry')}
          </button>
        </div>
      </div>
    );
  }

  if (!stats) return <AdminSkeleton tab={activeTab} />;

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen">
      <div className="flex flex-col h-full space-y-6">
        <header>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:flex-nowrap sm:gap-4">
            <div className="contents sm:block sm:min-w-0">
              <h1 className="order-1 min-w-0 text-2xl font-bold text-[#FF5722] tracking-tight">{t('title')}</h1>
              <p className="order-3 w-full text-fg-dim text-sm sm:mt-1">{t('description')}</p>
            </div>
            <div className="order-2 w-24 shrink-0">
              <SelectDropdown<Range>
                value={range}
                onChange={(val) => setRange(val as Range)}
                options={RANGE_OPTIONS}
                className="w-full"
                buttonClassName="h-8 sm:h-9 text-xs"
              />
            </div>
          </div>
        </header>

        <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 items-start">
          <aside className="w-full lg:w-48 shrink-0 pt-1">
            <div className="lg:sticky lg:top-6">
              <div className="mb-2 lg:mb-4">
                <p className="text-[11px] font-medium uppercase tracking-widest text-fg-faint">{t('dashboard')}</p>
              </div>
              <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
                <SideItem icon={Activity} label={t('tabs.overview')} active={activeTab === "overview"} onClick={() => setTab("overview")} />
                <SideItem icon={Users} label={t('tabs.users')} active={activeTab === "users"} onClick={() => setTab("users")} />
                <SideItem icon={HardDrive} label={t('tabs.infrastructure')} active={activeTab === "infrastructure"} onClick={() => setTab("infrastructure")} />
                {isAdmin && (
                  <SideItem icon={CreditCard} label={t('tabs.revenue')} active={activeTab === "revenue"} onClick={() => setTab("revenue")} />
                )}
                <SideItem icon={MessageSquare} label={t('tabs.support')} active={activeTab === "support"} onClick={() => setTab("support")} />
              </nav>
            </div>
          </aside>
          <div className="flex-1 min-w-0 w-full">
            <div>
              {refreshing ? (
                <>
                  {activeTab === "overview" && <OverviewTabSkeleton />}
                  {activeTab === "users" && <UsersTabSkeleton />}
                  {activeTab === "infrastructure" && <InfrastructureTabSkeleton />}
                  {isAdmin && activeTab === "revenue" && <RevenueTabSkeleton />}
                  {activeTab === "support" && <SupportTabSkeleton />}
                </>
              ) : (
                <>
                  {activeTab === "overview" && <OverviewTab stats={stats} currency={currency} range={range} showRevenue={isAdmin} />}
                  {activeTab === "users" && <UsersTab stats={stats} currency={currency} range={range} />}
                  {activeTab === "infrastructure" && <InfrastructureTab stats={stats} currency={currency} range={range} />}
                  {isAdmin && activeTab === "revenue" && <RevenueTab stats={stats} currency={currency} range={range} />}
                  {activeTab === "support" && <SupportTab stats={stats} currency={currency} range={range} />}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
