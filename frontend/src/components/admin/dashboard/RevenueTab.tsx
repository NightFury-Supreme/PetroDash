import React, { useMemo } from "react";
import { DollarSign, CreditCard, WalletCards, RefreshCw } from "lucide-react";
import { ResponsiveContainer, LineChart, AreaChart, Area, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, Line } from "recharts";
import { useFormatter, useTranslations } from "next-intl";
import { COLORS, Metric, PanelHeader, Legend, ChartTooltip, PlanTable } from "./AdminDashboardComponents";
import { localizeChartDays } from "./chartFormat";
import type { AdminStatsResponse } from "@/hooks/admin/dashboard";

export interface RevenueTabProps {
  stats: AdminStatsResponse;
  currency?: string;
  range: string;
}

export function RevenueTab({ stats, currency, range }: RevenueTabProps) {
  const t = useTranslations('admin.dashboard');
  const format = useFormatter();
  const financialData = useMemo(() => localizeChartDays(stats.financialData, format), [stats.financialData, format]);
  const planPurchaseData = useMemo(() => localizeChartDays(stats.planPurchaseData, format), [stats.planPurchaseData, format]);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 border-y border-foreground/[0.06] lg:grid-cols-4">
        <Metric icon={<DollarSign size={15} />} label={t('metrics.totalRevenue')} value={`${format.number(stats.metrics?.totalRevenue ?? 0)} ${currency || ''}`.trim()} detail={t('metrics.lastRange', { range })} trend={stats.metrics?.revenueTrend} />
        <Metric icon={<CreditCard size={15} />} label={t('metrics.planPurchases')} value={format.number(stats.metrics?.totalPlanPurchases ?? 0)} detail={t('metrics.lastRange', { range })} trend={stats.metrics?.purchasesTrend} />
        <Metric icon={<WalletCards size={15} />} label={t('metrics.averageOrder')} value={`${format.number(stats.metrics?.avgOrder || 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency || ''}`.trim()} detail={t('metrics.perPurchase')} trend={stats.metrics?.avgOrderTrend} />
        <Metric icon={<RefreshCw size={15} />} label={t('metrics.refunds')} value={`${format.number(stats.metrics?.refunds ?? 0)} ${currency || ''}`.trim()} detail={t('metrics.lastRange', { range })} trend={stats.metrics?.refundsTrend} negative={true} />
      </section>

      <section className="flex flex-col p-4 sm:p-6 border-b border-foreground/[0.06]">
        <PanelHeader kicker={t('revenueSection.incomeKicker')} title={t('revenueSection.revenueTitle')} description={t('revenueSection.revenueDescription')} />
        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 sm:mt-4">
          <Legend label={t('legends.revenue')} color={COLORS.primary} />
          <Legend label={t('legends.refunds')} color={COLORS.red} />
          <Legend label={t('legends.purchases')} color={COLORS.blue} />
        </div>
        <div className="h-[240px] sm:h-[330px] mt-4 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={financialData} accessibilityLayer={false}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} tickFormatter={(v: number) => `${v} ${currency || ''}`.trim()} />
              <Tooltip content={<ChartTooltip currency={currency} />} />
              <Line type="monotone" dataKey="revenue" name={t('legends.revenue')} stroke={COLORS.primary} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="refunds" name={t('legends.refunds')} stroke={COLORS.red} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="purchases" name={t('legends.purchases')} stroke={COLORS.blue} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="flex flex-col p-4 sm:p-6 border-b border-foreground/[0.06]">
        <PanelHeader kicker={t('revenueSection.planSalesKicker')} title={t('revenueSection.purchasedPlansTitle')} description={t('revenueSection.purchasedPlansDescription')} />
        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 sm:mt-4">
          {(stats.planRevenueData || []).map((p, i: number) => (
            <Legend key={p.name} label={p.name} color={Object.values(COLORS)[i % Object.values(COLORS).length]} />
          ))}
        </div>
        <div className="h-[240px] sm:h-[330px] mt-4 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={planPurchaseData} accessibilityLayer={false}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
              <Tooltip content={<ChartTooltip currency={currency} />} />
              {(stats.planRevenueData || []).map((p, i: number) => (
                <Area key={p.name} type="monotone" dataKey={p.name} name={p.name} stroke={Object.values(COLORS)[i % Object.values(COLORS).length]} fill={Object.values(COLORS)[i % Object.values(COLORS).length]} fillOpacity=".08" strokeWidth={2} />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 border-b border-foreground/[0.06] divide-y divide-foreground/[0.06] lg:divide-y-0">
        <div className="flex flex-col p-4 sm:p-6 lg:border-e lg:border-foreground/[0.06] lg:last:border-e-0">
          <PanelHeader kicker={t('revenueSection.planBreakdownKicker')} title={t('revenueSection.planBreakdownTitle')} description={t('revenueSection.planBreakdownDescription')} />
          <PlanTable planRevenueData={stats.planRevenueData || []} currency={currency} />
        </div>
        <div className="flex flex-col p-4 sm:p-6 lg:border-e lg:border-foreground/[0.06] lg:last:border-e-0">
          <PanelHeader kicker={t('revenueSection.planRevenueKicker')} title={t('revenueSection.planRevenueTitle')} description={t('revenueSection.planRevenueDescription')} />
          <div className="h-[210px] sm:h-[250px] mt-4 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.planRevenueData || []} accessibilityLayer={false}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 9 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 9 }} tickFormatter={(v: number) => `${v} ${currency || ''}`.trim()} />
                <Tooltip content={<ChartTooltip currency={currency} />} />
                <Bar dataKey="revenue" name={t('legends.revenue')} fill={COLORS.primary} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
