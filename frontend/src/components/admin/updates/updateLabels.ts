import type { UpdateProgress } from './hooks/updateApi';

export const normalizeVersion = (value?: string | null) => (value || '').trim().replace(/^v/i, '');

export function getUpdateStepLabel(step: string | undefined, t: (key: string) => string) {
  switch (step) {
    case 'queued': return t('stepQueued');
    case 'validating': return t('stepValidating');
    case 'preparing': return t('stepPreparing');
    case 'pulling': return t('stepPulling');
    case 'recreating': return t('stepRecreating');
    case 'verifying': return t('stepVerifying');
    case 'finalizing': return t('stepFinalizing');
    case 'done': return t('stepDone');
    case 'failed': return t('stepFailed');
    default: return t('stepApplying');
  }
}

export function getUpdateStatusTitle(current: UpdateProgress, t: (key: string) => string) {
  switch (current.status) {
    case 'queued': return t('updateQueued');
    case 'running': return t('updateRunning');
    case 'completed': return t('updateCompleted');
    case 'failed': return t('updateFailed');
    default: return '';
  }
}

export function getUpdateStatusDescription(
  current: UpdateProgress,
  fallbackVersion: string,
  t: (key: string, values?: Record<string, string>) => string
) {
  switch (current.status) {
    case 'queued': return t('updateQueuedDesc');
    case 'running': return t('updateRunningDesc');
    case 'completed': return t('updateCompletedDesc', { version: current.targetVersion || fallbackVersion });
    case 'failed': return t('updateFailedDesc');
    default: return '';
  }
}

export function formatProgressVersion(update?: UpdateProgress | null) {
  if (!update) return '';
  if (update.fromVersion && update.targetVersion) {
    return `v${update.fromVersion} → v${update.targetVersion}`;
  }
  return update.targetVersion ? `v${update.targetVersion}` : '';
}
