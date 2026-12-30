import React, { useState, useCallback, useEffect, useRef } from 'react';
import { ClipboardList, Copy, Check, ChevronDown } from 'lucide-react';
import { useTranslations, useFormatter } from 'next-intl';
import { useToast } from '@/components/ui/ToastProvider';
import { ActivityLogSkeleton } from '@/components/skeletons/profile';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  ActionCell,
  StatusBadge,
  ExpandedPanel,
  parseUserAgent,
  type LogEntry,
  type SharedLogsTableProps,
} from './logs';

export type { LogEntry, SharedLogsTableProps };

function RequestIdCell({ id }: { id?: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tCommon = useTranslations('Common');
  const { showSuccess, showError } = useToast();

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!id) return;
      navigator.clipboard
        .writeText(id)
        .then(() => {
          setCopied(true);
          showSuccess(tCommon('copiedSuccess'));
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => setCopied(false), 1500);
        })
        .catch(() => {
          showError(tCommon('error'));
        });
    },
    [id, showError, showSuccess, tCommon]
  );

  return (
    <div
      className="min-w-0 hidden md:flex items-center gap-1.5"
      onClick={(e) => e.stopPropagation()}
    >
      <span className="font-mono text-[10px] text-foreground/35 select-none">
        {typeof id === 'string' && id.length > 0 ? id.slice(-8) : '-'}
      </span>
      {typeof id === 'string' && id.length > 0 && (
        <button
          type="button"
          onClick={handleCopy}
          title={tCommon('copy')}
          aria-label={tCommon('copy')}
          className="inline-flex items-center justify-center rounded p-1 text-foreground/30 transition-colors hover:text-foreground/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]"
        >
          {copied ? (
            <Check size={11} className="text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Copy size={11} />
          )}
        </button>
      )}
    </div>
  );
}

export function SharedLogsTable({ logs, loading, variant }: SharedLogsTableProps) {
  const t = useTranslations('UI');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const toggle = (id: string) => setExpandedId((prev) => (prev === id ? null : id));

  return (
    <div className="w-full font-sans">
      <div className="hidden md:grid grid-cols-[2fr_1.5fr_110px_140px_96px_44px] gap-4 px-4 sm:px-5 pb-3 border-b border-foreground/[0.06] text-[9px] uppercase tracking-[0.13em] text-fg-faint">
        <span>{tCommon('action')}</span>
        <span>{tCommon('deviceBrowser')}</span>
        <span>{tCommon('status')}</span>
        <span>{t('date')}</span>
        <span>{t('requestId')}</span>
        <span />
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
        {loading && <ActivityLogSkeleton showHeader={false} />}

        {!loading && logs.length === 0 && (
          <EmptyState icon={ClipboardList} title={t('noActivity')} />
        )}

        {!loading &&
          logs.map((log) => {
            const meta = log.meta ?? log.metadata ?? {};
            const isExpanded = expandedId === log.id;
            const ip = log.ip ?? meta.ip;
            const isSelf = log.actorType === 'self';
            const displayIp = ip
              ? ip === '::1'
                ? '127.0.0.1'
                : typeof ip === 'string' && ip.startsWith('::ffff:')
                  ? ip.replace('::ffff:', '')
                  : ip
              : '-';
            const ua = parseUserAgent(log.userAgent ?? meta.userAgent, tCommon('unknown'));
            const dateText = (() => {
              try {
                const d = new Date(log.createdAt);
                if (isNaN(d.getTime())) return '-';
                return format.dateTime(d, {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                });
              } catch {
                return '-';
              }
            })();

            const panelId = `log-details-${log.id}`;

            return (
              <div key={log.id} className="transition-colors duration-150">
                <div
                  className="group flex flex-col gap-2 px-4 py-4 sm:px-5 md:grid md:grid-cols-[2fr_1.5fr_110px_140px_96px_44px] md:gap-4 md:items-center transition-colors duration-150 hover:bg-foreground/[0.02] cursor-pointer"
                  onClick={() => toggle(log.id)}
                >
                  <div className="flex items-start justify-between gap-2.5 md:contents">
                    <div className="min-w-0 flex-1">
                      <ActionCell
                        log={log}
                        variant={variant}
                        meta={meta}
                        isExpanded={isExpanded}
                        panelId={panelId}
                        onToggle={() => toggle(log.id)}
                      />
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 pt-0.5 md:hidden">
                      <StatusBadge log={log} />
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={panelId}
                        aria-label={isExpanded ? tCommon('collapse') : tCommon('expand')}
                        className="w-6 h-6 inline-flex items-center justify-center rounded text-fg-dim hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggle(log.id);
                        }}
                      >
                        <ChevronDown
                          size={13}
                          className={`transition-transform duration-200 ease-out ${isExpanded ? 'rotate-180' : ''}`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="min-w-0">
                    {variant === 'user' && !isSelf ? (
                      <div className="hidden md:block text-[11px] text-fg-faint font-mono">-</div>
                    ) : (
                      <>
                        <div className="hidden md:block text-[11px] text-fg-secondary font-mono truncate">
                          {displayIp}
                        </div>
                        <div className="hidden md:flex mt-0.5 text-[10px] text-fg-dim items-center gap-1.5 truncate">
                          <span className="truncate">{ua}</span>
                          {log.location && log.location !== 'Unknown Location' && (
                            <>
                              <span className="text-fg-faint">•</span>
                              <span className="truncate text-fg-secondary">{log.location}</span>
                            </>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-fg-dim md:hidden">
                          <span className="font-mono text-fg-secondary">{displayIp}</span>
                          <span className="text-fg-faint">•</span>
                          <span className="truncate">{ua}</span>
                          {log.location && log.location !== 'Unknown Location' && (
                            <>
                              <span className="text-fg-faint">•</span>
                              <span className="truncate">{log.location}</span>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="hidden md:block min-w-0">
                    <StatusBadge log={log} />
                  </div>

                  <div className="min-w-0">
                    <div className="text-[11px] text-fg-faint md:text-fg-dim tabular-nums">
                      {dateText}
                    </div>
                  </div>

                  <RequestIdCell id={log.id} />

                  <div className="hidden md:flex md:justify-end">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      aria-label={isExpanded ? tCommon('collapse') : tCommon('expand')}
                      className="w-6 h-6 inline-flex items-center justify-center rounded text-fg-dim hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(log.id);
                      }}
                    >
                      <ChevronDown
                        size={13}
                        className={`transition-transform duration-200 ease-out ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>
                </div>

                <div
                  id={panelId}
                  inert={!isExpanded}
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                    isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                  aria-hidden={!isExpanded}
                >
                  <div className="overflow-hidden">
                    <ExpandedPanel log={log} variant={variant} meta={meta} />
                  </div>
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );
}
