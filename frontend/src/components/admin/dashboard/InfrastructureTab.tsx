import React, { useMemo } from "react";
import { Server, Globe2, HardDrive } from "lucide-react";
import { ResponsiveContainer, LineChart, CartesianGrid, XAxis, YAxis, Tooltip, Line } from "recharts";
import { useFormatter, useTranslations } from "next-intl";
import { COLORS, Metric, PanelHeader, Legend, ChartTooltip, DistributionPanel } from "./AdminDashboardComponents";
import { localizeChartDays } from "./chartFormat";
import type { AdminStatsResponse } from "@/hooks/admin/dashboard";

export interface InfrastructureTabProps {
  stats: AdminStatsResponse;
  currency?: string;
  range: string;
}

export function InfrastructureTab({ stats, currency, range }: InfrastructureTabProps) {
  const t = useTranslations('admin.dashboard');
  const format = useFormatter();
  const infrastructureData = useMemo(() => localizeChartDays(stats.infrastructureData, format), [stats.infrastructureData, format]);
  const eggGrowthData = useMemo(() => localizeChartDays(stats.eggGrowthData, format), [stats.eggGrowthData, format]);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 border-y border-foreground/[0.06] lg:grid-cols-4">
        <Metric icon={<Server size={15} />} label={t('metrics.totalServers')} value={format.number(stats.metrics?.activeServers ?? 0)} detail={range ? t('metrics.lastRange', { range }) : t('metrics.allServers')} trend={stats.metrics?.serversTrend} />
        <Metric icon={<Server size={15} />} label={t('metrics.deletedServers')} value={format.number(stats.metrics?.deletedServers ?? 0)} detail={t('metrics.lastRange', { range })} trend={stats.metrics?.deletedServersTrend} negative={true} />
        <Metric icon={<Globe2 size={15} />} label={t('metrics.locations')} value={format.number(stats.metrics?.locationsCount ?? 0)} detail={t('metrics.configured')} trend={stats.metrics?.locationsTrend || "+0%"} />
        <Metric icon={<HardDrive size={15} />} label={t('metrics.eggs')} value={format.number(stats.metrics?.eggsCount ?? 0)} detail={t('metrics.configuredEggs')} trend={stats.metrics?.eggsTrend || "+0%"} />
      </section>
      
      <section className="flex flex-col p-4 sm:p-6 border-b border-foreground/[0.06]">
        <PanelHeader kicker={t('infrastructure.lifecycleKicker')} title={t('infrastructure.lifecycleTitle')} description={t('infrastructure.lifecycleDescription')} />
        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 sm:mt-4">
          <Legend label={t('legends.created')} color={COLORS.primary} />
          <Legend label={t('legends.deleted')} color={COLORS.red} />
        </div>
        <div className="h-[240px] sm:h-[330px] mt-4 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={infrastructureData} accessibilityLayer={false}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
              <Tooltip content={<ChartTooltip currency={currency} />} />
              <Line type="monotone" dataKey="created" name={t('legends.created')} stroke={COLORS.primary} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="deleted" name={t('legends.deleted')} stroke={COLORS.red} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="flex flex-col p-4 sm:p-6 border-b border-foreground/[0.06]">
        <PanelHeader kicker={t('infrastructure.eggActivityKicker')} title={t('infrastructure.eggActivityTitle')} description={t('infrastructure.eggActivityDescription')} />
        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 sm:mt-4">
          {(stats.eggDistribution || []).slice(0, 6).map((e, i: number) => (
            <Legend key={e.name} label={e.name} color={Object.values(COLORS)[i % Object.values(COLORS).length]} />
          ))}
        </div>
        <div className="h-[240px] sm:h-[330px] mt-4 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={eggGrowthData} accessibilityLayer={false}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
              <Tooltip content={<ChartTooltip currency={currency} />} />
              {(stats.eggDistribution || []).slice(0, 6).map((e, i: number) => (
                <Line key={e.name} type="monotone" dataKey={e.name} name={e.name} stroke={Object.values(COLORS)[i % Object.values(COLORS).length]} strokeWidth={2} dot={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 border-b border-foreground/[0.06] divide-y divide-foreground/[0.06] lg:divide-y-0">
        <DistributionPanel kicker={t('infrastructure.byLocationKicker')} title={t('infrastructure.locationTitle')} description={t('infrastructure.locationDescription')} items={stats.locations || []} icon={<Globe2 size={14} />} />
        <DistributionPanel kicker={t('infrastructure.byEggKicker')} title={t('infrastructure.eggTitle')} description={t('infrastructure.eggDescription')} items={stats.eggDistribution || []} icon={<HardDrive size={14} />} />
      </section>
    </div>
  );
}
