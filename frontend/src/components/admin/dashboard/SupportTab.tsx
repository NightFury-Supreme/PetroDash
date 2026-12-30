import React, { useMemo } from "react";
import { Ticket, MessageSquare, Clock3, CheckCircle2 } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, LineChart, CartesianGrid, XAxis, YAxis, Tooltip, Line, PieChart, Pie, Cell } from "recharts";
import { useFormatter, useTranslations } from "next-intl";
import { COLORS, Metric, PanelHeader, Legend, ChartTooltip } from "./AdminDashboardComponents";
import { formatDurationMs, localizeChartDays } from "./chartFormat";
import type { AdminStatsResponse, TicketLifecycleItem } from "@/hooks/admin/dashboard";

export interface SupportTabProps {
  stats: AdminStatsResponse;
  currency?: string;
  range?: string;
}

export function SupportTab({ stats, currency, range }: SupportTabProps) {
  const t = useTranslations('admin.dashboard');
  const tTickets = useTranslations('AdminTickets');
  const format = useFormatter();

  const localizedTicketLifecycle = useMemo<TicketLifecycleItem[]>(() => {
    const getLocalizedStatus = (statusName: string) => {
      const key = String(statusName || '').toLowerCase();
      switch (key) {
        case 'open':
          return tTickets('statusOpen');
        case 'pending':
          return tTickets('statusPending');
        case 'resolved':
          return tTickets('statusResolved');
        case 'closed':
          return tTickets('statusClosed');
        case 'deleted':
          return tTickets('statusDeleted');
        default:
          return statusName;
      }
    };

    return (stats.ticketLifecycle || []).map((item) => ({
      ...item,
      name: getLocalizedStatus(item.status || item.name),
      rawName: item.name,
    }));
  }, [stats.ticketLifecycle, tTickets]);

  const ticketData = useMemo(() => localizeChartDays(stats.ticketData, format), [stats.ticketData, format]);
  const responseData = useMemo(() => localizeChartDays(stats.responseData, format), [stats.responseData, format]);
  const avgResponseLabel = formatDurationMs(stats.metrics?.avgResponseMs, stats.metrics?.avgResponseTime, format);
  const avgResolutionLabel = formatDurationMs(stats.metrics?.avgResolutionMs, stats.metrics?.avgResolutionTime, format);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 border-y border-foreground/[0.06] lg:grid-cols-4">
        <Metric icon={<Ticket size={15} />} label={t('metrics.totalTickets')} value={format.number(stats.metrics?.totalTickets ?? 0)} detail={range ? t('metrics.lastRange', { range }) : t('metrics.allTickets')} trend={stats.metrics?.totalTicketsTrend} />
        <Metric icon={<MessageSquare size={15} />} label={t('metrics.open')} value={format.number(stats.metrics?.openTickets ?? 0)} detail={t('metrics.awaitingSupport')} trend={stats.metrics?.openTicketsTrend} negative={true} />
        <Metric icon={<Clock3 size={15} />} label={t('metrics.pending')} value={format.number(stats.metrics?.pendingTickets ?? 0)} detail={t('metrics.waitingForAction')} trend={stats.metrics?.pendingTicketsTrend} />
        <Metric icon={<CheckCircle2 size={15} />} label={t('metrics.resolved')} value={format.number(stats.metrics?.resolvedTickets ?? 0)} detail={t('metrics.awaitingClosure')} trend={stats.metrics?.resolvedTicketsTrend} />
      </section>

      <section className="flex flex-col p-4 sm:p-6 border-b border-foreground/[0.06]">
        <PanelHeader kicker={t('supportSection.lifecycleKicker')} title={t('supportSection.activityTitle')} description={t('supportSection.activityDescription')} />
        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 sm:mt-4">
          <Legend label={t('legends.created')} color={COLORS.primary} />
          <Legend label={t('legends.resolved')} color={COLORS.blue} />
          <Legend label={t('legends.closed')} color={COLORS.green} />
          <Legend label={t('legends.reopened')} color={COLORS.yellow} />
        </div>
        <div className="h-[240px] sm:h-[330px] mt-4 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={ticketData} accessibilityLayer={false}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
              <Tooltip content={<ChartTooltip currency={currency} />} />
              <Area type="monotone" dataKey="created" name={t('legends.created')} stroke={COLORS.primary} fill={COLORS.primary} fillOpacity=".08" strokeWidth={2} />
              <Line type="monotone" dataKey="resolved" name={t('legends.resolved')} stroke={COLORS.blue} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="closed" name={t('legends.closed')} stroke={COLORS.green} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="reopened" name={t('legends.reopened')} stroke={COLORS.yellow} strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 border-b border-foreground/[0.06] divide-y divide-foreground/[0.06] lg:divide-y-0">
        <div className="flex flex-col p-4 sm:p-6 lg:border-e lg:border-foreground/[0.06] lg:last:border-e-0">
          <PanelHeader kicker={t('supportSection.currentStateKicker')} title={t('supportSection.distributionTitle')} description={t('supportSection.distributionDescription')} />
          <div className="flex flex-col sm:flex-row items-center gap-6 sm:gap-8 mt-4">
            <div className="relative h-36 w-36 sm:h-40 sm:w-40 shrink-0">
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-fg-dim text-xs">
                <strong className="text-2xl font-semibold tabular-nums text-foreground leading-none mb-1">
                  {format.number(stats.metrics?.allTimeTickets ?? stats.metrics?.totalTickets ?? 0)}
                </strong>
                {t('supportSection.tickets')}
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart accessibilityLayer={false}>
                  <Pie data={localizedTicketLifecycle} dataKey="value" innerRadius="72%" outerRadius="100%" paddingAngle={3} stroke="none">
                    {localizedTicketLifecycle.map((item) => (
                      <Cell key={item.rawName || item.name} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip currency={currency} />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex w-full flex-col gap-3 sm:gap-4">
              {localizedTicketLifecycle.map((item) => (
                <div className="flex justify-between text-xs text-fg-dim" key={item.rawName || item.name}>
                  <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full shrink-0" style={{ background: item.color }} /><span>{item.name}</span></div>
                  <strong className="tabular-nums text-fg-secondary">{format.number(item.value)}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col p-4 sm:p-6 lg:border-e lg:border-foreground/[0.06] lg:last:border-e-0">
          <PanelHeader kicker={t('supportSection.performanceKicker')} title={t('supportSection.responseTitle')} description={t('supportSection.responseDescription')} />
          <div className="grid grid-cols-2 gap-4 mt-4 mb-2 sm:flex sm:gap-12">
            <div className="flex min-w-0 flex-col gap-1"><span className="text-[10px] font-medium uppercase tracking-widest text-fg-faint truncate">{t('supportSection.firstResponse')}</span><strong className="text-2xl sm:text-3xl tracking-tight tabular-nums text-foreground">{avgResponseLabel}</strong></div>
            <div className="flex min-w-0 flex-col gap-1"><span className="text-[10px] font-medium uppercase tracking-widest text-fg-faint truncate">{t('supportSection.avgResolution')}</span><strong className="text-2xl sm:text-3xl tracking-tight tabular-nums text-foreground">{avgResolutionLabel}</strong></div>
          </div>
          <div className="h-[170px] sm:h-[190px] mt-4 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={responseData} accessibilityLayer={false}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 9 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 9 }} tickFormatter={(v: number) => {
                  if (v >= 1440) return `${format.number(v / 1440, { maximumFractionDigits: 0 })}d`;
                  if (v >= 60) return `${format.number(v / 60, { maximumFractionDigits: 0 })}h`;
                  return `${format.number(v)}m`;
                }} />
                <Tooltip content={<ChartTooltip currency={currency} />} />
                <Line type="monotone" dataKey="response" name={t('supportSection.firstResponse')} stroke={COLORS.primary} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="resolution" name={t('supportSection.resolution')} stroke={COLORS.blue} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
