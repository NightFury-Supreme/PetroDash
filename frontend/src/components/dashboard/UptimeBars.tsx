"use client";

import React, { useRef, useState } from 'react';
import { useIsClient } from '@/hooks/useIsClient';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { useFormatter } from 'next-intl';

export interface StatusHistory {
  date: string;
  status: string;
  uptime: number;
  downtimeMinutes?: number;
}

export interface UptimeLabels {
  daysAgo: string;
  today: string;
  noDowntime: string;
  noDataDay: string;
  uptimeStr: string;
  hrsStr: string;
  minsStr: string;
}

export function UptimeBars({
  name,
  status,
  history,
  uptime,
  labels,
  statusLabels,
}: {
  name: string;
  status: string;
  history: StatusHistory[];
  uptime: number | null;
  labels: UptimeLabels;
  statusLabels: Record<string, string>;
}) {
  const format = useFormatter();
  const [hoverData, setHoverData] = useState<{ day: StatusHistory; rect: DOMRect; index: number } | null>(null);
  const barRefs = useRef<Array<HTMLDivElement | null>>([]);
  const mounted = useIsClient();

  const filledHistory = history || [];
  const formattedUptime = uptime === null
    ? labels.noDataDay
    : `${format.number(uptime, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% ${labels.uptimeStr}`;
  const summaryLabel = `${name}: ${statusLabels[status] || status}, ${formattedUptime} (${labels.daysAgo} - ${labels.today})`;

  const formatDowntime = (minutes?: number) => {
    if (minutes === undefined || minutes <= 0) return '';
    const hrs = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return hrs > 0
      ? `${format.number(hrs)} ${labels.hrsStr} ${format.number(mins)} ${labels.minsStr}`
      : `${format.number(mins)} ${labels.minsStr}`;
  };

  const activeDaySummary = hoverData
    ? hoverData.day.status === "No Data"
      ? `${hoverData.day.date}: ${labels.noDataDay}`
      : hoverData.day.uptime >= 100
        ? `${hoverData.day.date}: ${labels.noDowntime}`
        : `${hoverData.day.date}: ${statusLabels[hoverData.day.status] || hoverData.day.status} ${formatDowntime(hoverData.day.downtimeMinutes)}`.trim()
    : '';

  const tooltipLeft = hoverData && mounted
    ? Math.max(96, Math.min(window.innerWidth - 96, hoverData.rect.left + hoverData.rect.width / 2))
    : 0;

  const focusDay = (index: number) => {
    const clamped = Math.max(0, Math.min(filledHistory.length - 1, index));
    const el = barRefs.current[clamped];
    const day = filledHistory[clamped];
    if (!el || !day) return;
    setHoverData({ day, rect: el.getBoundingClientRect(), index: clamped });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (filledHistory.length === 0) return;
    if (e.key === 'Escape') {
      setHoverData(null);
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusDay(hoverData ? hoverData.index - 1 : filledHistory.length - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusDay(hoverData ? hoverData.index + 1 : filledHistory.length - 1);
    }
  };

  return (
    <div className="mt-1.5">
      <div
        role="img"
        tabIndex={0}
        aria-label={summaryLabel}
        onFocus={() => {
          if (filledHistory.length > 0) focusDay(filledHistory.length - 1);
        }}
        onBlur={() => setHoverData(null)}
        onKeyDown={handleKeyDown}
        onMouseLeave={() => setHoverData(null)}
        className="flex items-center gap-[1px] sm:gap-[2px] w-full h-5 sm:h-6 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]/70 focus-visible:ring-offset-1 focus-visible:ring-offset-background"
      >
        {filledHistory.map((day, i) => {
          let bgColor = "bg-[#10b981]";
          if (day.status === "Major Outage") bgColor = "bg-[#ef4444]";
          else if (day.status === "Partial Outage") bgColor = "bg-[#f59e0b]";
          else if (day.status === "Degraded") bgColor = "bg-[#fcd34d]";
          else if (day.status === "No Data") bgColor = "bg-surface-strong";
          const isFocused = hoverData?.index === i;

          return (
            <div
              key={day.date || i}
              ref={(node) => { barRefs.current[i] = node; }}
              aria-hidden="true"
              onMouseEnter={(e) => {
                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                setHoverData({ day, rect, index: i });
              }}
              className={`flex-1 h-full rounded-[1px] ${bgColor} transition-all duration-150 cursor-pointer hover:brightness-110 dark:hover:brightness-150 hover:scale-y-110 origin-bottom ${isFocused ? 'scale-y-110 brightness-110 dark:brightness-150' : ''}`}
            />
          );
        })}
      </div>

      {mounted && hoverData && createPortal(
        <div
          className="fixed z-[10000] pointer-events-none transform -translate-x-1/2 -translate-y-full pb-2"
          style={{
            left: tooltipLeft,
            top: hoverData.rect.top,
          }}
        >
          <div className="w-max max-w-[calc(100vw-24px)] bg-surface-5 border border-line-subtle text-fg-body text-xs rounded p-3 relative">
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
                  {formatDowntime(hoverData.day.downtimeMinutes)}
                </span>
              </div>
            )}
            <div className="absolute -bottom-[5px] left-1/2 transform -translate-x-1/2 rotate-45 rtl:-rotate-45 w-2.5 h-2.5 bg-surface-5 border-e border-b border-line-subtle"></div>
          </div>
        </div>,
        document.body
      )}
      <span className="sr-only" aria-live="polite" aria-atomic="true">{activeDaySummary}</span>

      <div className="flex items-center justify-between gap-2 h-4 mt-1.5 sm:mt-2 text-[10px] sm:text-[11px]">
        <div className="flex items-center gap-2 w-full min-w-0 text-fg-subtle">
          <span className="shrink-0 whitespace-nowrap">{labels.daysAgo}</span>
          <div className="flex-1 min-w-[8px] h-[1px] bg-surface-highest"></div>
          <span className="shrink-0 whitespace-nowrap text-fg-dim font-medium tabular-nums">
            {formattedUptime}
          </span>
          <div className="flex-1 min-w-[8px] h-[1px] bg-surface-highest"></div>
          <span className="shrink-0 whitespace-nowrap">{labels.today}</span>
        </div>
      </div>
    </div>
  );
}
