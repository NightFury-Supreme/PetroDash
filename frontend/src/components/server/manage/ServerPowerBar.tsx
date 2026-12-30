'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Cpu, Database, HardDrive, Network, Clock, Globe } from 'lucide-react';
import { COLORS } from '@/components/admin/dashboard/AdminDashboardComponents';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { useToast } from '@/components/ui/ToastProvider';
import { formatBytes, formatUptime } from '@/hooks/server/manage';
import type {
  ServerClientDetails,
  ServerRuntimeStats,
  ServerStatsPoint,
} from '@/hooks/server/manage';
import { InlineMetricSparkline } from './InlineMetricSparkline';
import { getServerPowerBadge } from './serverState';

interface ServerPowerBarProps {
  details: ServerClientDetails;
  stats: ServerRuntimeStats | null;
  history: ServerStatsPoint[];
}

const CELL_BORDER_CLASSES = [
  'border-b border-e lg:border-b lg:border-e xl:border-b-0 xl:border-e',
  'border-b border-e-0 lg:border-b lg:border-e xl:border-b-0 xl:border-e',
  'border-b border-e lg:border-b lg:border-e-0 xl:border-b-0 xl:border-e',
  'border-b border-e-0 lg:border-b-0 lg:border-e xl:border-b-0 xl:border-e',
  'border-b-0 border-e lg:border-b-0 lg:border-e xl:border-b-0 xl:border-e',
  'border-b-0 border-e-0 lg:border-b-0 lg:border-e-0 xl:border-b-0 xl:border-e-0',
] as const;

function formatPrimaryAddress(allocation: ServerClientDetails['primaryAllocation']): string {
  if (!allocation?.host || !allocation.port) return '';
  const host = allocation.host.trim();
  const formattedHost = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
  return `${formattedHost}:${allocation.port}`;
}

export function ServerPowerBar({
  details,
  stats,
  history,
}: ServerPowerBarProps) {
  const t = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const { showSuccess, showError } = useToast();

  const state = (stats?.currentState || 'offline').toLowerCase();
  const res = stats?.resources;
  const cpuMax = Math.max(details.limits.cpuPercent || 100, 10);
  const memMax = Math.max(details.limits.memoryMb || 512, 64);
  const diskMax = Math.max(details.limits.diskMb || 1024, 64);
  const isStopped = state === 'offline' || state === 'stopped';
  const diskMb = res ? Number((res.diskBytes / (1024 * 1024)).toFixed(2)) : 0;
  const powerBadge = getServerPowerBadge(state, t);
  const primaryAddress = formatPrimaryAddress(details.primaryAllocation);

  const handleCopyAddress = async () => {
    if (!primaryAddress) return;
    try {
      await navigator.clipboard.writeText(primaryAddress);
      showSuccess(tCommon('copiedSuccess'));
    } catch {
      showError(t('errors.copyFailed'));
    }
  };

  return (
    <section className="grid grid-cols-2 border-b border-foreground/[0.06] lg:grid-cols-3 xl:grid-cols-6">
      <div className={`flex min-w-0 items-center justify-between gap-2 border-foreground/[0.06] p-3 sm:p-4 ${CELL_BORDER_CLASSES[0]}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-fg-dim">
            <Cpu size={13} className="shrink-0" />
            <span className="truncate">{t('stats.cpu')}</span>
          </div>
          <div className="mt-1.5 sm:mt-2 truncate font-mono text-base sm:text-xl font-semibold text-foreground tabular-nums">
            {res ? `${format.number(res.cpuAbsolute, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : '—'}
          </div>
          <div className="mt-0.5 sm:mt-1 truncate text-[10px] sm:text-[11px] text-fg-dim tabular-nums">
            {t('stats.limit')}: {format.number(details.limits.cpuPercent)}%
          </div>
        </div>
        <div className="hidden shrink-0 sm:block">
          <InlineMetricSparkline
            data={history}
            series={[{ dataKey: 'cpu', name: t('stats.cpu'), color: COLORS.primary }]}
            unit="%"
            maxDomain={cpuMax}
            isFlat={isStopped}
          />
        </div>
      </div>

      <div className={`flex min-w-0 items-center justify-between gap-2 border-foreground/[0.06] p-3 sm:p-4 ${CELL_BORDER_CLASSES[1]}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-fg-dim">
            <Database size={13} className="shrink-0" />
            <span className="truncate">{t('stats.memory')}</span>
          </div>
          <div className="mt-1.5 sm:mt-2 truncate font-mono text-base sm:text-xl font-semibold text-foreground tabular-nums">
            {res ? formatBytes(res.memoryBytes) : '—'}
          </div>
          <div className="mt-0.5 sm:mt-1 truncate text-[10px] sm:text-[11px] text-fg-dim tabular-nums">
            {t('stats.limit')}: {format.number(details.limits.memoryMb)} MB
          </div>
        </div>
        <div className="hidden shrink-0 sm:block">
          <InlineMetricSparkline
            data={history}
            series={[{ dataKey: 'memoryMb', name: t('stats.memory'), color: COLORS.blue }]}
            unit="MB"
            maxDomain={memMax}
            isFlat={isStopped}
          />
        </div>
      </div>

      <div className={`flex min-w-0 items-center justify-between gap-2 border-foreground/[0.06] p-3 sm:p-4 ${CELL_BORDER_CLASSES[2]}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-fg-dim">
            <HardDrive size={13} className="shrink-0" />
            <span className="truncate">{t('stats.disk')}</span>
          </div>
          <div className="mt-1.5 sm:mt-2 truncate font-mono text-base sm:text-xl font-semibold text-foreground tabular-nums">
            {res ? formatBytes(res.diskBytes) : '—'}
          </div>
          <div className="mt-0.5 sm:mt-1 truncate text-[10px] sm:text-[11px] text-fg-dim tabular-nums">
            {t('stats.limit')}: {format.number(details.limits.diskMb)} MB
          </div>
        </div>
        <div className="hidden shrink-0 sm:block">
          <InlineMetricSparkline
            data={history}
            series={[{ dataKey: 'diskMb', name: t('stats.disk'), color: COLORS.cyan }]}
            unit="MB"
            maxDomain={diskMax}
            isFlat={isStopped}
            flatValues={{ diskMb }}
          />
        </div>
      </div>

      <div className={`flex min-w-0 items-center justify-between gap-2 border-foreground/[0.06] p-3 sm:p-4 ${CELL_BORDER_CLASSES[3]}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-fg-dim">
            <Network size={13} className="shrink-0" />
            <span className="truncate">{t('stats.network')}</span>
          </div>
          <div className="mt-1.5 sm:mt-2 truncate font-mono text-xs sm:text-sm font-semibold text-foreground tabular-nums">
            {res ? `${t('stats.rx')}: ${formatBytes(res.networkRxBytes)}` : '—'}
          </div>
          <div className="mt-0.5 sm:mt-1 truncate font-mono text-[10px] sm:text-[11px] text-fg-dim tabular-nums">
            {res ? `${t('stats.tx')}: ${formatBytes(res.networkTxBytes)}` : ''}
          </div>
        </div>
        <div className="hidden shrink-0 sm:block">
          <InlineMetricSparkline
            data={history}
            series={[
              { dataKey: 'rxRateKb', name: t('stats.rx'), color: COLORS.green },
              { dataKey: 'txRateKb', name: t('stats.tx'), color: COLORS.yellow },
            ]}
            unit="KB/s"
            isFlat={isStopped}
          />
        </div>
      </div>

      <div className={`min-w-0 border-foreground/[0.06] p-3 sm:p-4 ${CELL_BORDER_CLASSES[4]}`}>
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-fg-dim">
          <Clock size={13} className="shrink-0" />
          <span className="truncate">{t('stats.uptime')}</span>
        </div>
        <div className="mt-1.5 sm:mt-2 truncate font-mono text-base sm:text-xl font-semibold text-foreground tabular-nums">
          {res && state !== 'offline' ? formatUptime(res.uptimeMs) : '—'}
        </div>
        <div className="mt-1 sm:mt-1.5">
          <StatusIndicator status={powerBadge.status} label={powerBadge.label} size="sm" />
        </div>
      </div>

      <div className={`min-w-0 border-foreground/[0.06] p-3 sm:p-4 ${CELL_BORDER_CLASSES[5]}`}>
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-fg-dim">
          <Globe size={13} className="shrink-0" />
          <span className="truncate">{t('stats.address')}</span>
        </div>
        {primaryAddress ? (
          <button
            type="button"
            dir="ltr"
            onClick={() => void handleCopyAddress()}
            title={t('common.copy')}
            className="mt-1.5 sm:mt-2 block w-full truncate text-start font-mono text-xs sm:text-sm font-semibold text-foreground transition-opacity hover:opacity-75 cursor-pointer"
          >
            {primaryAddress}
          </button>
        ) : (
          <div className="mt-1.5 sm:mt-2 font-mono text-xs sm:text-sm font-semibold text-fg-dim">—</div>
        )}
      </div>
    </section>
  );
}
