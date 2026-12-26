"use client";

import React, { useState } from 'react';
import { useIsClient } from '@/hooks/useIsClient';
import { createPortal } from 'react-dom';
import { Activity, AlertTriangle, Server, X } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { useTranslations } from 'next-intl';
import { useSystemStatus } from '@/hooks/dashboard';

interface StatusHistory {
  date: string;
  status: string;
  uptime: number;
  downtimeMinutes?: number;
}

const UptimeBars = ({ history, uptime, labels, statusLabels }: { 
  history: StatusHistory[], 
  uptime: number, 
  labels: { daysAgo: string; today: string; noDowntime: string; noDataDay: string; uptimeStr: string; hrsStr: string; minsStr: string },
  statusLabels: Record<string, string>
}) => {
  const [hoverData, setHoverData] = useState<{ day: StatusHistory, rect: DOMRect } | null>(null);
  const mounted = useIsClient();

  const filledHistory = history || [];
  
  return (
    <div className="mt-1">
      <div className="flex items-center gap-[2px] w-full h-6">
        {filledHistory.map((day, i) => {
          let bgColor = "bg-[#10b981]";
          if (day.status === "Major Outage") bgColor = "bg-[#ef4444]";
          else if (day.status === "Partial Outage") bgColor = "bg-[#f59e0b]";
          else if (day.status === "Degraded") bgColor = "bg-[#fcd34d]";
          else if (day.status === "No Data") bgColor = "bg-surface-strong";

          return (
            <div
              key={i}
              onMouseEnter={(e) => {
                const rect = (e.target as HTMLElement).getBoundingClientRect();
                setHoverData({ day, rect });
              }}
              onMouseLeave={() => setHoverData(null)}
              className={`flex-1 h-full rounded-[1px] ${bgColor} transition-all duration-150 cursor-pointer hover:brightness-110 dark:hover:brightness-150 hover:scale-y-110 origin-bottom`}
            />
          );
        })}
      </div>
      
      {mounted && hoverData && createPortal(
        <div 
          className="fixed z-[10000] pointer-events-none transform -translate-x-1/2 -translate-y-full pb-2"
          style={{ 
            left: hoverData.rect.left + hoverData.rect.width / 2, 
            top: hoverData.rect.top 
          }}
        >
          <div className="w-max bg-surface-5 border border-line-subtle text-fg-body text-xs rounded p-3 relative">
            <div className="font-medium text-fg-muted mb-2">{hoverData.day.date}</div>
            {hoverData.day.status === "No Data" ? (
              <div className="text-fg-dim">{labels.noDataDay}</div>
            ) : hoverData.day.uptime >= 100 ? (
              <div className="text-fg-dim">{labels.noDowntime}</div>
            ) : (
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  {hoverData.day.status === 'Major Outage' ? (
                    <X className="w-3.5 h-3.5 text-[#ef4444]" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-[#f59e0b]" />
                  )}
                  <span className="font-medium text-fg-body">{statusLabels[hoverData.day.status] || hoverData.day.status}</span>
                </div>
                <span className="text-fg-dim">
                  {hoverData.day.downtimeMinutes !== undefined && hoverData.day.downtimeMinutes > 0 ? (
                    (() => {
                      const hrs = Math.floor(hoverData.day.downtimeMinutes / 60);
                      const mins = Math.round(hoverData.day.downtimeMinutes % 60);
                      return hrs > 0 ? `${hrs} ${labels.hrsStr} ${mins} ${labels.minsStr}` : `${mins} ${labels.minsStr}`;
                    })()
                  ) : ''}
                </span>
              </div>
            )}
            <div className="absolute -bottom-[5px] left-1/2 transform -translate-x-1/2 rotate-45 w-2.5 h-2.5 bg-surface-5 border-r border-b border-line-subtle"></div>
          </div>
        </div>,
        document.body
      )}

      <div className="flex items-center justify-between h-4 mt-2 text-[11px]">
        <div className="flex items-center gap-2 w-full text-fg-subtle">
          <span>{labels.daysAgo}</span>
          <div className="flex-1 h-[1px] bg-surface-highest"></div>
          <span className="text-fg-dim font-medium">{uptime.toFixed(2)} % {labels.uptimeStr}</span>
          <div className="flex-1 h-[1px] bg-surface-highest"></div>
          <span>{labels.today}</span>
        </div>
      </div>
    </div>
  );
};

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
  uptime: number;
  labels: { daysAgo: string; today: string; noDowntime: string; noDataDay: string; uptimeStr: string; hrsStr: string; minsStr: string };
  statusLabels: Record<string, string>;
}) => {
  let statusColor = "text-status-success";
  if (status === "Major Outage") statusColor = "text-status-danger";
  else if (status === "Partial Outage") statusColor = "text-status-warning";
  else if (status === "Degraded") statusColor = "text-amber-600 dark:text-[#fcd34d]";

  return (
    <div className="mb-6 last:mb-0">
      <div className="flex justify-between items-center text-xs">
        <div className="flex items-center gap-2 text-fg-body font-medium">
          {name}
        </div>
        <div className="flex items-center gap-3">
          {ping !== undefined && ping !== null && ping >= 0 && (
            <span className="text-fg-dim hidden sm:inline-block">{ping}ms</span>
          )}
          <span className={`font-bold ${statusColor}`}>{statusLabels[status] || status}</span>
        </div>
      </div>
      <UptimeBars history={history} uptime={uptime} labels={labels} statusLabels={statusLabels} />
    </div>
  );
};

export function DashboardStatus() {
  const { data, loading } = useSystemStatus(30000);
  const t = useTranslations('Dashboard');

  const uptimeLabels = {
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
    <div className="flex flex-col h-full overflow-hidden p-6">
      <div className="flex flex-wrap justify-between items-center gap-2 mb-6 shrink-0 min-w-0">
        <div className="flex items-center gap-2 text-fg-dim">
          <Activity size={16} />
          <span className="font-medium text-sm tracking-wide text-foreground">{t('systemStatus')}</span>
        </div>
        
        {data && (
          (() => {
            let overallStatus = t('allNormal');
            let bannerClasses = "bg-[#10b981]/10 text-status-success";
            let dotClass = "bg-[#10b981]";

            const allStatuses = [data.panel.status, ...data.nodes.map((n) => n.status)];
            if (allStatuses.some((s) => s === "Major Outage")) {
              overallStatus = t('majorOutage');
              bannerClasses = "bg-[#ef4444]/10 text-status-danger";
              dotClass = "bg-[#ef4444]";
            } else if (allStatuses.some((s: string) => s === "Partial Outage" || s === "Degraded")) {
              overallStatus = t('someIssues');
              bannerClasses = "bg-[#f59e0b]/10 text-status-warning";
              dotClass = "bg-[#f59e0b]";
            }

            return (
              <div className={`flex items-center gap-2 border border-line rounded-md px-2 py-1 text-xs ${bannerClasses}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`}></span>
                {overallStatus}
              </div>
            );
          })()
        )}
      </div>

      <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
        {loading ? (
          <div className="flex-1 space-y-6 mt-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="mb-6 last:mb-0">
                <div className="flex justify-between mb-2">
                  <div className="w-24 h-4 bg-surface-card rounded animate-pulse"></div>
                  <div className="w-16 h-4 bg-surface-card rounded animate-pulse"></div>
                </div>
                <div className="w-full h-6 bg-surface-card rounded animate-pulse mb-2"></div>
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
            {data.nodes.map(node => (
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
