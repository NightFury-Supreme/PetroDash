'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Server, Play, RotateCw, Square, Skull, Loader2, Coins, RefreshCw, Copy, Check } from 'lucide-react';
import { SafeImage } from '@/components/ui/SafeImage';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { RenewalStatusBadge } from '@/components/server/RenewalStatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { resolveCdnUrl } from '@/utils/cdn';
import { formatCoins } from '@/utils/billing';
import type { PowerSignal, ServerClientDetails } from '@/hooks/server/manage';
import { getServerPowerBadge } from './serverState';
import { hasServerPermission } from './subuserPermissions';

interface ServerManageBannerProps {
  details: ServerClientDetails;
  currentState: string;
  sendingPower: PowerSignal | null;
  actionsDisabled: boolean;
  onPower: (signal: PowerSignal) => void;
  onRenew?: () => void;
}

export function ServerManageBanner({
  details,
  currentState,
  sendingPower,
  actionsDisabled,
  onPower,
  onRenew,
}: ServerManageBannerProps) {
  const t = useTranslations('ServerManage');
  const tDashboard = useTranslations('Dashboard');
  const { showSuccess, showError } = useToast();
  const [copiedId, setCopiedId] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyServerId = async () => {
    try {
      await navigator.clipboard.writeText(details.serverId);
      setCopiedId(true);
      showSuccess(t('errors.copied'));
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedId(false);
      }, 1500);
    } catch {
      showError(t('errors.copyFailed'));
    }
  };

  const state = currentState.toLowerCase();
  const renewalExpired = details.access?.role !== 'admin' && Boolean(details.renewal?.required && details.renewal?.isExpired);
  const busy = Boolean(sendingPower) || actionsDisabled;
  const { label: stateLabel, status: indicatorStatus } = getServerPowerBadge(state, t);
  const canStart = hasServerPermission(details.access, 'control.start') && !renewalExpired;
  const canRestart = hasServerPermission(details.access, 'control.restart') && !renewalExpired;
  const canStop = hasServerPermission(details.access, 'control.stop');

  const eggSrc = resolveCdnUrl(details.eggIcon);
  const flagSrc = resolveCdnUrl(details.locationFlag);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-[#FF5722]">
          {t('headerTitle')}
        </h1>
        <p className="mt-1 text-sm text-fg-dim">
          {t('headerSubtitle')}
        </p>
      </header>

      <section className="flex flex-col gap-4 border-b border-foreground/[0.06] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="truncate text-lg font-semibold text-foreground">
              {details.name}
            </h2>
            <StatusIndicator status={indicatorStatus} label={stateLabel} size="sm" />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-dim">
            <button
              type="button"
              dir="ltr"
              onClick={() => void handleCopyServerId()}
              title={t('common.copy')}
              aria-label={`${t('common.copy')} ${details.serverId}`}
              className="inline-flex cursor-pointer items-center gap-1 rounded font-mono transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#FF5722]/60"
            >
              <span>{details.serverId}</span>
              {copiedId ? (
                <Check size={11} className="shrink-0 text-emerald-500" />
              ) : (
                <Copy size={11} className="shrink-0 opacity-60" />
              )}
            </button>
            {details.locationName && (
              <span className="inline-flex items-center gap-1.5">
                {flagSrc && (
                  <SafeImage
                    src={flagSrc}
                    alt={details.locationName}
                    className="h-3 w-4 rounded-[2px] object-cover opacity-90"
                  />
                )}
                <span>{details.locationName}</span>
              </span>
            )}
            {details.eggName && (
              <span className="inline-flex items-center gap-1.5">
                {eggSrc ? (
                  <SafeImage
                    src={eggSrc}
                    alt={details.eggName}
                    className="h-3.5 w-3.5 shrink-0 object-contain"
                  />
                ) : (
                  <Server size={12} strokeWidth={1.5} className="shrink-0 text-fg-dim" />
                )}
                <span>{details.eggName}</span>
              </span>
            )}
            {details.billing?.mode === 'hourly' && (
              <span className="inline-flex items-center gap-1 font-mono text-fg-muted">
                <Coins size={12} className="text-fg-dim" />
                {formatCoins(details.billing.hourlyRate)} {t('billing.perHr')}
              </span>
            )}
            <RenewalStatusBadge renewal={details.renewal} showExact />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {onRenew && details.access?.role === 'owner' && details.renewal?.enabled && !details.renewal.exempt && (
            <button
              type="button"
              onClick={onRenew}
              className="flex items-center gap-1.5 rounded-md border border-line bg-surface-5 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-hover"
            >
              <RefreshCw size={13} />
              {tDashboard('renewal.button')}
            </button>
          )}
          <button
            type="button"
            disabled={busy || !canStart || state === 'running' || state === 'starting'}
            onClick={() => onPower('start')}
            className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sendingPower === 'start' ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
            {t('power.start')}
          </button>

          <button
            type="button"
            disabled={busy || !canRestart || state === 'offline'}
            onClick={() => onPower('restart')}
            className="flex items-center gap-1.5 rounded-md border border-line bg-surface-5 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sendingPower === 'restart' ? <Loader2 size={13} className="animate-spin" /> : <RotateCw size={13} />}
            {t('power.restart')}
          </button>

          <button
            type="button"
            disabled={busy || !canStop || state === 'offline' || state === 'stopping'}
            onClick={() => onPower('stop')}
            className="flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 transition-colors hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sendingPower === 'stop' ? <Loader2 size={13} className="animate-spin" /> : <Square size={13} />}
            {t('power.stop')}
          </button>

          <button
            type="button"
            disabled={busy || !canStop || state === 'offline'}
            onClick={() => onPower('kill')}
            className="flex items-center gap-1.5 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 transition-colors hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sendingPower === 'kill' ? <Loader2 size={13} className="animate-spin" /> : <Skull size={13} />}
            {t('power.kill')}
          </button>
        </div>
      </section>
    </div>
  );
}
