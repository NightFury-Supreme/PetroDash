'use client';

import React, { useState } from 'react';
import { Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';
import { useServerPurge } from '@/hooks/admin/settings/useServerPurge';
import { PurgePolicyDrawer } from './PurgePolicyDrawer';
import { PurgeConfirmDrawer, type PurgeConfirmRequest } from './PurgeConfirmDrawer';

export function ServerPurgePanel() {
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  const { data, loading, saving, running, error, reload, savePurge, runPurge } = useServerPurge();
  const [policyOpen, setPolicyOpen] = useState(false);
  const [confirmReq, setConfirmReq] = useState<PurgeConfirmRequest | null>(null);

  const formatHours = (hours: number) =>
    hours >= 24 && hours % 24 === 0
      ? t('purgeDurationDays', { count: hours / 24 })
      : t('purgeDurationHours', { count: hours });

  if (loading && !data) {
    return <AdminSettingsTabSkeleton rows={3} />;
  }

  if (error && !data) {
    return (
      <div className="space-y-4 py-10 text-center">
        <p className="text-sm text-red-500">{t('purgeLoadFailed')}</p>
        <button
          type="button"
          onClick={() => void reload(true)}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#FF5722] px-4 text-xs font-medium text-white transition hover:bg-[#F4511E]"
        >
          <RefreshCw size={13} /> {tCommon('retry')}
        </button>
      </div>
    );
  }

  if (!data) return null;
  const { serverPurge, summary } = data;
  const busy = saving || running;

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      <section className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">{t('purgeAutoEnabled')}</h2>
            <p className="mt-1 text-xs text-fg-dim">
              {formatHours(serverPurge.afterHours)} · {t('purgeAutoEnabledDesc')}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => setPolicyOpen(true)}
            className="self-start sm:self-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-3 text-xs font-medium text-fg-secondary transition hover:bg-surface-card disabled:opacity-50"
          >
            <Pencil size={12} /> {tCommon('edit')}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 border-y border-foreground/[0.06] py-5">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.13em] text-fg-faint">{t('purgeStatTotal')}</p>
            <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">{format.number(summary.totalServers)}</p>
          </div>
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.13em] text-fg-faint">{t('purgeStatSuspended')}</p>
            <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">{format.number(summary.suspendedServers)}</p>
          </div>
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.13em] text-fg-faint">{t('purgeStatEligible')}</p>
            <p className="mt-1 text-xl font-semibold text-[#FF5722] tabular-nums">{format.number(summary.eligibleSuspendedServers)}</p>
          </div>
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.13em] text-fg-faint">{t('purgeStatLastRun')}</p>
            <p className="mt-1 text-xs font-medium text-fg-secondary tabular-nums">
              {serverPurge.lastAutoPurgeAt
                ? `${format.dateTime(new Date(serverPurge.lastAutoPurgeAt), { dateStyle: 'short', timeStyle: 'short' })} (${format.number(serverPurge.lastAutoPurgeCount)})`
                : t('purgeNeverRun')}
            </p>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{t('purgeManualTitle')}</h2>
          <p className="mt-0.5 text-xs text-fg-dim">{t('purgeManualDesc')}</p>
        </div>
        <button
          type="button"
          disabled={busy || summary.totalServers === 0}
          onClick={() => setConfirmReq({ initialTarget: summary.suspendedServers > 0 ? 'suspended' : 'all' })}
          className="self-start sm:self-auto inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-red-500 px-3.5 text-xs font-medium text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 size={13} /> {t('purgeOpenBtn')}
        </button>
      </section>

      <PurgePolicyDrawer
        isOpen={policyOpen}
        config={serverPurge}
        saving={saving}
        onClose={() => setPolicyOpen(false)}
        onSave={async (patch) => {
          await savePurge(patch, t('purgeSettingsUpdated'));
        }}
      />

      <PurgeConfirmDrawer
        request={confirmReq}
        totalServers={summary.totalServers}
        suspendedServers={summary.suspendedServers}
        eligibleSuspendedServers={summary.eligibleSuspendedServers}
        running={running}
        onClose={() => setConfirmReq(null)}
        onConfirm={async (payload) => {
          await runPurge(payload);
        }}
      />
    </div>
  );
}
