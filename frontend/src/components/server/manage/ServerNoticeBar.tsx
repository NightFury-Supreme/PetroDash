'use client';

import { useTranslations } from 'next-intl';
import { AlertTriangle } from 'lucide-react';
import type { ServerClientDetails, ServerManageMode } from '@/hooks/server/manage';

interface ServerNoticeBarProps {
  mode: ServerManageMode;
  details: ServerClientDetails;
  isSuspended: boolean;
  isRenewalExpired: boolean;
  isReinstalling: boolean;
  unsuspending: boolean;
  onAdminUnsuspend: () => void;
}

export function ServerNoticeBar({
  mode,
  details,
  isSuspended,
  isRenewalExpired,
  isReinstalling,
  unsuspending,
  onAdminUnsuspend,
}: ServerNoticeBarProps) {
  const t = useTranslations('ServerManage');
  const tAdminServers = useTranslations('admin.servers');

  const visible =
    isSuspended ||
    isRenewalExpired ||
    isReinstalling ||
    details.isNodeUnderMaintenance ||
    details.isInstalling ||
    details.isTransferring;

  if (!visible) return null;

  const message =
    isSuspended && details.suspensionReason === 'renewal_expired'
      ? t('errors.renewalExpiredNotice')
      : isSuspended
      ? t('errors.suspendedNotice')
      : isRenewalExpired
      ? t('errors.renewalExpiredNotice')
      : isReinstalling || details.isInstalling
      ? t('errors.reinstallingDesc')
      : details.isTransferring
      ? t('errors.transferringNotice')
      : t('errors.maintenanceNotice');

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-s-2 border-amber-500/60 ps-3 py-0.5 text-xs text-amber-600/90 dark:text-amber-400/90">
      <div className="flex items-center gap-2">
        <AlertTriangle size={13} className="shrink-0" />
        <span>{message}</span>
      </div>
      {mode === 'admin' && isSuspended && (
        <button
          type="button"
          disabled={unsuspending}
          onClick={onAdminUnsuspend}
          className="shrink-0 text-xs font-medium text-[#FF5722] transition-colors hover:text-[#ff6939] disabled:opacity-50"
        >
          {unsuspending ? tAdminServers('unsuspending') : tAdminServers('unsuspendServer')}
        </button>
      )}
    </div>
  );
}
