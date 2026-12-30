import React, { useMemo } from "react";
import { Users, Server, DollarSign, CreditCard, Globe2, HardDrive } from "lucide-react";
import { ResponsiveContainer, LineChart, CartesianGrid, XAxis, YAxis, Tooltip, Line } from "recharts";
import { useFormatter, useTranslations } from "next-intl";
import { COLORS, Metric, PanelHeader, Legend, ChartTooltip, DistributionPanel } from "./AdminDashboardComponents";
import { localizeChartDays } from "./chartFormat";
import type { AdminStatsResponse } from "@/hooks/admin/dashboard";

export interface OverviewTabProps {
  stats: AdminStatsResponse;
  currency?: string;
  range?: string;
  showRevenue?: boolean;
}

export function OverviewTab({ stats, currency, range, showRevenue = true }: OverviewTabProps) {
  const t = useTranslations('admin.dashboard');
  const format = useFormatter();
  const overviewData = useMemo(() => localizeChartDays(stats.overviewData, format), [stats.overviewData, format]);

  return (
    <div className="space-y-6">
      <section className={`grid grid-cols-2 border-y border-foreground/[0.06] ${showRevenue ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        <Metric icon={<Users size={15} />} label={t('metrics.totalUsers')} value={format.number(stats.metrics?.totalUsers ?? 0)} detail={range ? t('metrics.lastRange', { range }) : t('metrics.registeredAccounts')} trend={stats.metrics?.usersTrend} />
        <Metric icon={<Server size={15} />} label={t('metrics.activeServers')} value={format.number(stats.metrics?.activeServers ?? 0)} detail={range ? t('metrics.lastRange', { range }) : t('metrics.currentlyRunning')} trend={stats.metrics?.serversTrend} />
        {showRevenue && (
          <Metric icon={<DollarSign size={15} />} label={t('metrics.revenue')} value={`${format.number(stats.metrics?.totalRevenue ?? 0)} ${currency || ''}`.trim()} detail={range ? t('metrics.lastRange', { range }) : t('metrics.allTime')} trend={stats.metrics?.revenueTrend} />
        )}
        <Metric icon={<CreditCard size={15} />} label={t('metrics.purchases')} value={format.number(stats.metrics?.totalPlanPurchases ?? 0)} detail={range ? t('metrics.lastRange', { range }) : t('metrics.completedOrders')} trend={stats.metrics?.purchasesTrend} />
      </section>
      
      <section className="flex flex-col p-4 sm:p-6 border-b border-foreground/[0.06]">
        <PanelHeader kicker={t('performance.kicker')} title={t('performance.title')} description={t('performance.description')} />
        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 sm:mt-4">
          <Legend label={t('legends.users')} color={COLORS.primary} />
          <Legend label={t('legends.servers')} color={COLORS.blue} />
          <Legend label={t('legends.purchases')} color={COLORS.green} />
          {showRevenue && <Legend label={t('legends.revenue')} color={COLORS.yellow} />}
        </div>
        <div className="h-[240px] sm:h-[330px] mt-4 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={overviewData} accessibilityLayer={false}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
              <Tooltip content={<ChartTooltip currency={currency} />} />
              <Line type="monotone" dataKey="users" name={t('legends.users')} stroke={COLORS.primary} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="servers" name={t('legends.servers')} stroke={COLORS.blue} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="purchases" name={t('legends.purchases')} stroke={COLORS.green} strokeWidth={2} dot={false} />
              {showRevenue && <Line type="monotone" dataKey="revenue" name={t('legends.revenue')} stroke={COLORS.yellow} strokeWidth={2} dot={false} />}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
      
      <section className="grid grid-cols-1 lg:grid-cols-2 border-b border-foreground/[0.06] divide-y divide-foreground/[0.06] lg:divide-y-0">
        <DistributionPanel kicker={t('locations.kicker')} title={t('locations.title')} description={t('locations.description')} items={stats.locations || []} icon={<Globe2 size={14} />} />
        <DistributionPanel kicker={t('eggs.kicker')} title={t('eggs.title')} description={t('eggs.description')} items={stats.eggDistribution || []} icon={<HardDrive size={14} />} />
      </section>
    </div>
  );
}
