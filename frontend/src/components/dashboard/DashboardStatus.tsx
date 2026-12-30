"use client";

import React from 'react';
import { Activity, Server } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { useFormatter, useTranslations } from 'next-intl';
import { useSystemStatus } from '@/hooks/dashboard';
import { UptimeBars, type StatusHistory, type UptimeLabels } from './UptimeBars';

const StatusCard = ({
  name,
  status,
  history,
  ping,
  uptime,
  labels,
  statusLabels,
}: {
  name: string;
  status: string;
  history: StatusHistory[];
  ping?: number | null;
  uptime: number | null;
  labels: UptimeLabels;
  statusLabels: Record<string, string>;
}) => {
  const format = useFormatter();
  let statusColor = "text-status-success";
  if (status === "Major Outage") statusColor = "text-status-danger";
  else if (status === "Partial Outage") statusColor = "text-status-warning";
  else if (status === "Degraded") statusColor = "text-amber-600 dark:text-[#fcd34d]";
  else if (status === "No Data") statusColor = "text-fg-subtle";

  return (
    <div className="mb-4 sm:mb-6 last:mb-0">
      <div className="flex justify-between items-center gap-3 text-xs">
        <div className="flex min-w-0 items-center gap-2 text-fg-body font-medium">
          <span className="truncate">{name}</span>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {ping !== undefined && ping !== null && ping >= 0 && (
            <span className="text-fg-dim hidden sm:inline-block tabular-nums">{format.number(ping)}ms</span>
          )}
          <span className={`font-semibold sm:font-bold whitespace-nowrap ${statusColor}`}>{statusLabels[status] || status}</span>
        </div>
      </div>
      <UptimeBars name={name} status={status} history={history} uptime={uptime} labels={labels} statusLabels={statusLabels} />
    </div>
  );
};

export function DashboardStatus() {
  const { data, loading } = useSystemStatus(30000);
  const t = useTranslations('Dashboard');

  const uptimeLabels: UptimeLabels = {
    daysAgo: t('daysAgo'),
    today: t('today'),
    noDowntime: t('noDowntime'),
    noDataDay: t('noDataDay'),
    uptimeStr: t('uptimeStr'),
    hrsStr: t('hrsStr'),
    minsStr: t('minsStr'),
  };

  const statusLabels: Record<string, string> = {
    'Operational': t('operational'),
    'Major Outage': t('majorOutageStatus'),
    'Partial Outage': t('partialOutage'),
    'Degraded': t('degraded'),
    'No Data': t('noData'),
  };

  return (
    <div className="flex flex-col h-full overflow-hidden p-4 sm:p-6">
      <div className="flex flex-wrap justify-between items-center gap-2 mb-4 sm:mb-6 shrink-0 min-w-0">
        <div className="flex min-w-0 items-center gap-2 text-fg-dim">
          <Activity size={16} className="shrink-0" />
          <span className="truncate font-medium text-sm tracking-wide text-foreground">{t('systemStatus')}</span>
        </div>

        {data && (() => {
          let overallStatus = t('allNormal');
          let textClass = "text-status-success";
          let dotClass = "bg-[#10b981]";

          const allStatuses = [data.panel.status, ...data.nodes.map((n) => n.status)];
          if (allStatuses.some((s) => s === "Major Outage")) {
            overallStatus = t('majorOutage');
            textClass = "text-status-danger";
            dotClass = "bg-[#ef4444]";
          } else if (allStatuses.some((s: string) => s === "Partial Outage" || s === "Degraded")) {
            overallStatus = t('someIssues');
            textClass = "text-status-warning";
            dotClass = "bg-[#f59e0b]";
          } else if (allStatuses.every((s) => s === "No Data")) {
            overallStatus = t('noData');
            textClass = "text-fg-subtle";
            dotClass = "bg-fg-subtle";
          }

          return (
            <div className={`flex items-center gap-1.5 text-xs font-medium shrink-0 ${textClass}`}>
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}></span>
              <span className="whitespace-nowrap">{overallStatus}</span>
            </div>
          );
        })()}
      </div>

      <div className="flex-1 lg:overflow-y-auto lg:pe-2 custom-scrollbar">
        {loading ? (
          <div className="flex-1 space-y-4 sm:space-y-6 mt-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="mb-4 sm:mb-6 last:mb-0">
                <div className="flex justify-between mb-2">
                  <div className="w-24 h-4 bg-surface-card rounded animate-pulse"></div>
                  <div className="w-16 h-4 bg-surface-card rounded animate-pulse"></div>
                </div>
                <div className="w-full h-5 sm:h-6 bg-surface-card rounded animate-pulse mb-2"></div>
                <div className="flex justify-between items-center">
                  <div className="w-16 h-3 bg-surface-card rounded animate-pulse"></div>
                  <div className="flex-1 h-[1px] bg-surface-card mx-2"></div>
                  <div className="w-20 h-3 bg-surface-card rounded animate-pulse"></div>
                  <div className="flex-1 h-[1px] bg-surface-card mx-2"></div>
                  <div className="w-12 h-3 bg-surface-card rounded animate-pulse"></div>
                </div>
              </div>
            ))}
          </div>
        ) : data ? (
          <>
            <StatusCard
              name={t('panel')}
              status={data.panel.status}
              history={data.panel.history}
              ping={data.panel.ping}
              uptime={data.panel.uptime}
              labels={uptimeLabels}
              statusLabels={statusLabels}
            />
            {data.nodes.map((node) => (
              <StatusCard
                key={node.id}
                name={node.name}
                status={node.status}
                history={node.history}
                ping={node.ping}
                uptime={node.uptime}
                labels={uptimeLabels}
                statusLabels={statusLabels}
              />
            ))}
            {data.nodes.length === 0 && (
              <EmptyState icon={Server} title={t('noNodesConfigured')} className="py-10" />
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
