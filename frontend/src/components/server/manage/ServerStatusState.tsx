'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Server, Loader2, RefreshCw, ShieldAlert, Clock, SearchX, AlertTriangle, ArrowLeft, PlayCircle } from 'lucide-react';
import { useRouter } from '@/i18n/routing';
import { ErrorState, DashboardButton, ErrorDescription } from '@/components/ui/ErrorState';
import type { ServerManageMode, ServerStatusDetails } from '@/hooks/server/manage';

interface ServerStatusStateProps {
  mode: ServerManageMode;
  code: string;
  details: ServerStatusDetails | null;
  unsuspending?: boolean;
  onRetry: () => void;
  onRenew?: () => void;
  onUnsuspend?: () => void;
}

export function ServerStatusState({
  mode,
  code,
  details,
  unsuspending = false,
  onRetry,
  onRenew,
  onUnsuspend,
}: ServerStatusStateProps) {
  const t = useTranslations('ServerManage');
  const tDash = useTranslations('Dashboard');
  const tAdminServers = useTranslations('admin.servers');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const router = useRouter();

  const isQueued = code === 'ERR_SERVER_QUEUED';
  const isCreating = code === 'ERR_SERVER_CREATING';
  const isReinstalling = code === 'ERR_SERVER_REINSTALLING';
  const isSuspended = code === 'ERR_SERVER_SUSPENDED_ACTION' || code === 'ERR_SERVER_SUSPENDED';
  const isRenewalSuspended = isSuspended && details?.suspensionReason === 'renewal_expired';
  const isNotFound = code === 'ERR_SERVER_NOT_FOUND' || code === 'ERR_INVALID_ID' || code === 'ERR_PANEL_SERVER_NOT_FOUND';
  const isError = code === 'ERR_SERVER_ERROR';
  const notConfigured = code === 'ERR_CLIENT_API_NOT_CONFIGURED';

  const backHref = mode === 'admin' ? '/admin/servers' : '/dashboard';
  const serverName = details?.name;

  let icon = <Server strokeWidth={1.5} className="h-16 w-16 sm:h-20 sm:w-20" />;
  let kicker = tCommon('errors.loadError');
  let title = t('errors.loadFailedTitle');
  let description: React.ReactNode = <ErrorDescription error={code} topic="Server" />;

  if (isQueued) {
    icon = <Clock strokeWidth={1.5} className="h-16 w-16 sm:h-20 sm:w-20" />;
    kicker = tDash('statusQueued');
    title = serverName ? t('statusPages.queuedTitleNamed', { name: serverName }) : t('statusPages.queuedTitle');
    description = (
      <div className="space-y-1.5">
        <p>{t('statusPages.queuedDesc')}</p>
        {typeof details?.queuePosition === 'number' && (
          <p className="font-mono text-xs text-fg-secondary">
            {t('statusPages.queuePosition', {
              position: details.queuePosition,
              total: details.queueTotal || details.queuePosition,
            })}
          </p>
        )}
      </div>
    );
  } else if (isCreating) {
    icon = <Loader2 strokeWidth={1.5} className="h-16 w-16 sm:h-20 sm:w-20 animate-spin" />;
    kicker = tDash('statusCreating');
    title = serverName ? t('statusPages.creatingTitleNamed', { name: serverName }) : t('statusPages.creatingTitle');
    description = <p>{t('statusPages.creatingDesc')}</p>;
  } else if (isReinstalling) {
    icon = <RefreshCw strokeWidth={1.5} className="h-16 w-16 sm:h-20 sm:w-20 animate-spin" />;
    kicker = tDash('statusReinstalling');
    title = serverName ? t('statusPages.reinstallingTitleNamed', { name: serverName }) : t('errors.reinstallingTitle');
    description = <p>{t('errors.reinstallingDesc')}</p>;
  } else if (isRenewalSuspended) {
    icon = <Clock strokeWidth={1.5} className="h-16 w-16 sm:h-20 sm:w-20" />;
    kicker = tDash('renewal.statusExpired');
    title = serverName ? t('statusPages.renewalExpiredTitleNamed', { name: serverName }) : t('statusPages.renewalExpiredTitle');
    description = <p>{t('statusPages.renewalExpiredDesc')}</p>;
  } else if (isSuspended) {
    icon = <ShieldAlert strokeWidth={1.5} className="h-16 w-16 sm:h-20 sm:w-20" />;
    kicker = tDash('statusSuspended');
    title = serverName ? t('statusPages.suspendedTitleNamed', { name: serverName }) : t('statusPages.suspendedTitle');
    const until = details?.suspendedUntil ? new Date(details.suspendedUntil) : null;
    description = (
      <div className="space-y-1.5">
        <p>{t('statusPages.suspendedDesc')}</p>
        {details?.suspensionReason && (
          <p className="text-xs text-fg-secondary">
            {t('statusPages.reasonLabel')}: <span className="font-medium">{details.suspensionReason}</span>
          </p>
        )}
        {until && !Number.isNaN(until.getTime()) && (
          <p className="font-mono text-xs text-fg-dim">
            {t('statusPages.untilLabel')}: {format.dateTime(until, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
          </p>
        )}
      </div>
    );
  } else if (isNotFound) {
    icon = <SearchX strokeWidth={1.5} className="h-16 w-16 sm:h-20 sm:w-20" />;
    kicker = '404';
    title = t('statusPages.notFoundTitle');
    description = <p>{t('statusPages.notFoundDesc')}</p>;
  } else if (isError) {
    icon = <AlertTriangle strokeWidth={1.5} className="h-16 w-16 sm:h-20 sm:w-20" />;
    kicker = tDash('statusFailed');
    title = serverName ? t('statusPages.failedTitleNamed', { name: serverName }) : t('statusPages.failedTitle');
    description = <p>{t('statusPages.failedDesc')}</p>;
  } else if (notConfigured) {
    title = t('errors.notConfiguredTitle');
    description = <p>{t('errors.notConfiguredDesc')}</p>;
  }

  const canRenewFromSuspended = Boolean(
    isSuspended &&
    onRenew &&
    details?.suspensionReason === 'renewal_expired' &&
    details?.renewal?.enabled &&
    !details?.renewal?.exempt
  );
  const canAdminUnsuspend = Boolean(isSuspended && mode === 'admin' && onUnsuspend);

  return (
    <div className="min-h-screen bg-background">
      <ErrorState
        fullScreen={false}
        icon={icon}
        kicker={kicker}
        title={title}
        errorString={isQueued || isCreating || isReinstalling || isNotFound || isRenewalSuspended ? undefined : code}
        description={description}
        buttons={
          <>
            {canAdminUnsuspend && (
              <button
                type="button"
                disabled={unsuspending}
                onClick={onUnsuspend}
                className="flex items-center gap-2 rounded-md bg-[#FF5722] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#ff6939] disabled:opacity-50"
              >
                {unsuspending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlayCircle className="h-3.5 w-3.5" />}
                {unsuspending ? tAdminServers('unsuspending') : tAdminServers('unsuspendServer')}
              </button>
            )}
            {canRenewFromSuspended && (
              <button
                type="button"
                onClick={onRenew}
                className={`flex items-center gap-2 rounded-md px-4 py-2 text-[13px] font-medium transition-colors ${
                  canAdminUnsuspend
                    ? 'border border-foreground/[0.08] bg-foreground/[0.03] text-fg-secondary hover:bg-foreground/[0.07]'
                    : 'bg-[#FF5722] text-white hover:bg-[#ff6939]'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {mode === 'admin' ? tAdminServers('renewal.extend') : tDash('renewal.button')}
              </button>
            )}
            {!isNotFound && !isSuspended && (
              <button
                type="button"
                onClick={onRetry}
                className="flex items-center gap-2 rounded-md bg-[#FF5722] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#ff6939]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> {tCommon('retry')}
              </button>
            )}
            {mode === 'admin' ? (
              <button
                type="button"
                onClick={() => router.push(backHref)}
                className="flex items-center gap-2 rounded-md border border-foreground/[0.08] bg-foreground/[0.03] px-4 py-2 text-[13px] font-medium text-fg-secondary transition-colors hover:bg-foreground/[0.07]"
              >
                <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                {t('statusPages.backToAdminServers')}
              </button>
            ) : (
              <DashboardButton variant="secondary" />
            )}
          </>
        }
      />
    </div>
  );
}
