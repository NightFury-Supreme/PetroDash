'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Server, Globe, Play, RotateCw, Square, Skull, Loader2, Coins, RefreshCw, Copy, Check } from 'lucide-react';
import { SafeImage } from '@/components/ui/SafeImage';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { RenewalStatusBadge } from '@/components/server/RenewalStatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { resolveCdnUrl } from '@/utils/cdn';
import { formatCoins } from '@/utils/billing';
import type { PowerSignal, ServerClientDetails } from '@/hooks/server/manage';
import { resolveServerStatusDisplay } from './serverState';
import { hasServerPermission } from './subuserPermissions';
import { isStaffOrAdmin } from '@/utils/roles';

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
  const tAdminServers = useTranslations('admin.servers');
  const tCommon = useTranslations('Common');
  const locale = useLocale();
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
  const isSuspended = Boolean(details.isSuspended || details.status === 'suspended');
  const renewalExpired = !isStaffOrAdmin(details.access?.role) && Boolean(details.renewal?.required && details.renewal?.isExpired);
  const busy = Boolean(sendingPower) || actionsDisabled;
  const { label: stateLabel, status: indicatorStatus } = resolveServerStatusDisplay(
    {
      status: details.status || 'active',
      powerState: state,
      suspended: isSuspended,
      suspensionReason: details.suspensionReason || null,
      renewal: details.renewal || null,
    },
    {
      suspended: tDashboard('statusSuspended'),
      reinstalling: tDashboard('statusReinstalling'),
      creating: tDashboard('statusCreating'),
      queued: tDashboard('statusQueued'),
      unreachable: tDashboard('statusUnreachable'),
      failed: tDashboard('statusFailed'),
      active: tCommon('active'),
      renewalGrace: tDashboard('renewal.statusGrace'),
      renewalExpired: tDashboard('renewal.statusExpired'),
      renewalSuspended: tDashboard('renewal.statusExpired'),
    },
    t
  );
  const canStart = hasServerPermission(details.access, 'control.start') && !renewalExpired;
  const canRestart = hasServerPermission(details.access, 'control.restart') && !renewalExpired;
  const canStop = hasServerPermission(details.access, 'control.stop');

  const eggSrc = resolveCdnUrl(details.eggIcon);
  const flagSrc = resolveCdnUrl(details.locationFlag);

  return (
    <div className="space-y-4 sm:space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-[#FF5722]">
          {t('headerTitle')}
        </h1>
        <p className="mt-1 text-sm text-fg-dim">
          {t('headerSubtitle')}
        </p>
      </header>

      <section className="flex flex-col gap-4 border-b border-foreground/[0.06] pb-5 sm:pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <h2 className="min-w-0 break-words sm:truncate text-lg font-semibold tracking-tight text-foreground">
              {details.name}
            </h2>
            <StatusIndicator status={indicatorStatus} label={stateLabel} size="sm" />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-fg-dim">
            <button
              type="button"
              dir="ltr"
              onClick={() => void handleCopyServerId()}
              title={t('common.copy')}
              aria-label={`${t('common.copy')} ${details.serverId}`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded font-mono text-fg-subtle transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#FF5722]/60"
            >
              <span>{details.serverId}</span>
              {copiedId ? (
                <Check size={11} className="shrink-0 text-emerald-500" />
              ) : (
                <Copy size={11} className="shrink-0 opacity-60" />
              )}
            </button>

            {details.locationName && (
              <>
                <span className="text-foreground/15" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-fg-muted">
                  <SafeImage
                    src={flagSrc}
                    alt={details.locationName}
                    className="h-3 w-4 rounded-[2px] object-cover opacity-90"
                    fallback={<Globe size={12} strokeWidth={1.5} className="shrink-0 text-fg-faint" />}
                  />
                  <span>{details.locationName}</span>
                </span>
              </>
            )}

            {details.eggName && (
              <>
                <span className="text-foreground/15" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-fg-muted">
                  <SafeImage
                    src={eggSrc}
                    alt={details.eggName}
                    className="h-3.5 w-3.5 shrink-0 object-contain"
                    fallback={<Server size={12} strokeWidth={1.5} className="shrink-0 text-fg-faint" />}
                  />
                  <span>{details.eggName}</span>
                </span>
              </>
            )}

            {details.billing?.mode === 'hourly' && (
              <>
                <span className="text-foreground/15" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono text-fg-muted">
                  <Coins size={12} className="text-fg-faint" />
                  {formatCoins(details.billing.hourlyRate, locale)} {t('billing.perHr')}
                </span>
              </>
            )}

            {details.renewal?.enabled && (
              <>
                <span className="text-foreground/15" aria-hidden="true">·</span>
                <RenewalStatusBadge renewal={details.renewal} showExact />
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 lg:shrink-0">
          {onRenew && (details.access?.role === 'owner' || details.access?.role === 'admin') && details.renewal?.enabled && !details.renewal.exempt && (
            <button
              type="button"
              onClick={onRenew}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-[#FF5722]/35 bg-[#FF5722]/[0.06] px-2.5 sm:px-3 text-xs font-medium text-[#FF5722] transition-all duration-150 hover:bg-[#FF5722]/15"
            >
              <RefreshCw size={12} />
              {details.access?.role === 'admin' ? tAdminServers('renewal.extend') : tDashboard('renewal.button')}
            </button>
          )}
          <button
            type="button"
            disabled={busy || !canStart || state === 'running' || state === 'starting'}
            onClick={() => onPower('start')}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-emerald-500/25 bg-emerald-500/[0.06] px-2.5 sm:px-3 text-xs font-medium text-emerald-600 dark:text-emerald-400 transition-all duration-150 hover:bg-emerald-500/15 disabled:cursor-not-allowed disabled:opacity-35"
          >
            {sendingPower === 'start' ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
            {t('power.start')}
          </button>

          <button
            type="button"
            disabled={busy || !canRestart || state === 'offline'}
            onClick={() => onPower('restart')}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-foreground/[0.08] bg-foreground/[0.02] px-2.5 sm:px-3 text-xs font-medium text-fg-secondary transition-all duration-150 hover:bg-foreground/[0.06] disabled:cursor-not-allowed disabled:opacity-35"
          >
            {sendingPower === 'restart' ? <Loader2 size={12} className="animate-spin" /> : <RotateCw size={12} />}
            {t('power.restart')}
          </button>

          <button
            type="button"
            disabled={busy || !canStop || state === 'offline' || state === 'stopping'}
            onClick={() => onPower('stop')}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-amber-500/25 bg-amber-500/[0.06] px-2.5 sm:px-3 text-xs font-medium text-amber-600 dark:text-amber-400 transition-all duration-150 hover:bg-amber-500/15 disabled:cursor-not-allowed disabled:opacity-35"
          >
            {sendingPower === 'stop' ? <Loader2 size={12} className="animate-spin" /> : <Square size={12} />}
            {t('power.stop')}
          </button>

          <button
            type="button"
            disabled={busy || !canStop || state === 'offline'}
            onClick={() => onPower('kill')}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-red-500/25 bg-red-500/[0.06] px-2.5 sm:px-3 text-xs font-medium text-red-600 dark:text-red-400 transition-all duration-150 hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-35"
          >
            {sendingPower === 'kill' ? <Loader2 size={12} className="animate-spin" /> : <Skull size={12} />}
            {t('power.kill')}
          </button>
        </div>
      </section>
    </div>
  );
}
