"use client";

import React, { useState } from 'react';
import {
  RefreshCw,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Github,
  Download,
  Bell,
} from 'lucide-react';
import { useTranslations, useFormatter } from 'next-intl';
import { getSafeHttpUrl } from '@/utils/safeUrl';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';
import { useUpdateSystem } from './hooks/useUpdateSystem';
import { UpdateRow, UpdateSwitch } from './UpdateSystemRow';
import { UpdateConfirmDrawer } from './UpdateConfirmDrawer';
import { UpdateReleaseNotes } from './UpdateReleaseNotes';
import { UpdateProgressRow } from './UpdateProgressRow';
import { normalizeVersion } from './updateLabels';

export default function UpdateSystem() {
  const t = useTranslations('AdminUpdates');
  const format = useFormatter();

  const {
    updateInfo,
    statusData,
    isInitializing,
    isChecking,
    isSavingSettings,
    isApplying,
    error,
    actionError,
    checkForUpdates,
    saveSettings,
    applyUpdate,
  } = useUpdateSystem();

  const [confirmUpdate, setConfirmUpdate] = useState(false);

  const safeReleaseUrl = getSafeHttpUrl(updateInfo?.releaseUrl, false);
  const settings = statusData?.settings;
  const workerOnline = Boolean(statusData?.worker?.online);
  const update = statusData?.update;
  const isUpdateActive = update?.status === 'queued' || update?.status === 'running';

  const currentVersion = updateInfo?.currentVersion || statusData?.currentVersion || '';
  const isSettledResult = Boolean(
    update &&
    (update.status === 'completed' || update.status === 'failed') &&
    normalizeVersion(update.targetVersion) &&
    normalizeVersion(update.targetVersion) === normalizeVersion(currentVersion)
  );
  const showUpdateProgress = Boolean(update && update.status !== 'idle' && !isSettledResult);

  const formatDate = (value?: string | null) => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return format.dateTime(date, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleToggleAutoUpdate = (enabled: boolean) => {
    void saveSettings({ autoUpdateEnabled: enabled }).catch((err) => {
      console.warn('[UpdateSystem] failed to save auto-update setting', err);
    });
  };

  const handleConfirmUpdate = () => {
    if (!updateInfo?.latestVersion) return;
    setConfirmUpdate(false);
    void applyUpdate(updateInfo.latestVersion).catch((err) => {
      console.warn('[UpdateSystem] failed to start update', err);
    });
  };

  if (isInitializing && !statusData && !updateInfo) {
    return <AdminSettingsTabSkeleton rows={3} />;
  }

  const releaseNotes = updateInfo?.isUpdateAvailable && updateInfo.releaseNotes ? (
    <UpdateReleaseNotes notes={updateInfo.releaseNotes} />
  ) : undefined;

  return (
    <>
      <div className="space-y-6 animate-in fade-in duration-200">
        <section>
          <div className="mb-5 flex items-end justify-between">
            <div>
              <h3 className="text-lg font-semibold text-foreground">{t('systemUpdates')}</h3>
              <p className="mt-1.5 text-sm text-fg-dim">{t('subtitle')}</p>
            </div>
          </div>

          <div className="divide-y divide-foreground/[0.06]">
            {statusData && !workerOnline && (
              <UpdateRow
                icon={<AlertTriangle />}
                label={t('workerOffline')}
                description={t('workerOfflineDesc')}
                tone="danger"
              />
            )}

            {statusData && (
              <UpdateRow
                icon={<Bell />}
                label={t('autoUpdate')}
                align="center"
                description={
                  <>
                    {t('autoUpdateDesc')}
                    {settings?.lastCheckAt && (
                      <span className="mt-1 block text-[11px] text-fg-faint">
                        {t('lastChecked', { date: formatDate(settings.lastCheckAt) })}
                      </span>
                    )}
                  </>
                }
                topRight={
                  <UpdateSwitch
                    label={t('autoUpdate')}
                    checked={Boolean(settings?.autoUpdateEnabled)}
                    onChange={handleToggleAutoUpdate}
                    disabled={isInitializing || isSavingSettings || !settings}
                  />
                }
              />
            )}

            {showUpdateProgress && update ? (
              <UpdateProgressRow
                update={update}
                fallbackVersion={statusData?.currentVersion || ''}
                hasUpdateAvailable={Boolean(updateInfo?.isUpdateAvailable)}
                workerOnline={workerOnline}
                isApplying={isApplying}
                isUpdateActive={isUpdateActive}
                onRetry={() => setConfirmUpdate(true)}
              />
            ) : updateInfo ? (
              <UpdateRow
                icon={
                  updateInfo.isUpdateAvailable
                    ? <AlertTriangle className="text-[#FF5722]" />
                    : <CheckCircle className="text-emerald-600 dark:text-emerald-400" />
                }
                label={updateInfo.isUpdateAvailable ? t('updateAvailable') : t('upToDate')}
                description={
                  updateInfo.isUpdateAvailable
                    ? (updateInfo.publishedAt ? t('publishedOn', { date: formatDate(updateInfo.publishedAt) }) : '')
                    : t('runningLatestVersion')
                }
                topRight={
                  <span className="font-mono text-xs sm:text-sm text-fg-secondary tabular-nums break-words">
                    {updateInfo.isUpdateAvailable
                      ? `v${updateInfo.currentVersion} → v${updateInfo.latestVersion}`
                      : `v${updateInfo.currentVersion}`}
                  </span>
                }
                footer={releaseNotes}
              >
                {updateInfo.isUpdateAvailable ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmUpdate(true)}
                      disabled={!workerOnline || isApplying || isUpdateActive}
                      title={!workerOnline ? t('workerUnavailable') : undefined}
                      className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#FF5722] px-3 text-xs font-medium text-white transition hover:bg-[#F4511E] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Download size={14} />
                      {t('updateNow')}
                    </button>
                    {safeReleaseUrl && (
                      <a
                        href={safeReleaseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface-5 px-3 text-xs font-medium text-fg-secondary transition hover:bg-surface-card"
                      >
                        <Github size={14} />
                        {t('viewOnGitHub')}
                      </a>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => { void checkForUpdates(); }}
                    disabled={isChecking || isInitializing || isUpdateActive || isApplying}
                    className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface-5 px-3 text-xs font-medium text-fg-secondary transition hover:bg-surface-card disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw size={14} className={isChecking ? 'animate-spin' : ''} />
                    {isChecking ? t('checking') : t('checkNow')}
                  </button>
                )}
              </UpdateRow>
            ) : isChecking ? (
              <UpdateRow
                icon={<RefreshCw className="animate-spin" />}
                label={t('checking')}
                description={t('subtitle')}
              />
            ) : (
              <UpdateRow
                icon={<RefreshCw />}
                label={t('checkNow')}
                description={t('clickCheckForUpdates')}
              >
                <button
                  type="button"
                  onClick={() => { void checkForUpdates(); }}
                  disabled={isInitializing || isUpdateActive || isApplying}
                  className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface-5 px-3 text-xs font-medium text-fg-secondary transition hover:bg-surface-card disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw size={14} />
                  {t('checkNow')}
                </button>
              </UpdateRow>
            )}

            {error && (
              <UpdateRow
                icon={<XCircle />}
                label={t('failedToCheckUpdates')}
                description={error}
                tone="danger"
              />
            )}

            {actionError && (
              <UpdateRow
                icon={<XCircle />}
                label={t('updateActionFailed')}
                description={actionError}
                tone="danger"
              />
            )}
          </div>
        </section>
      </div>

      <UpdateConfirmDrawer
        isOpen={confirmUpdate && Boolean(updateInfo?.isUpdateAvailable)}
        onClose={() => setConfirmUpdate(false)}
        onConfirm={handleConfirmUpdate}
        currentVersion={currentVersion}
        targetVersion={updateInfo?.latestVersion || ''}
        isApplying={isApplying}
        workerOnline={workerOnline}
      />
    </>
  );
}
