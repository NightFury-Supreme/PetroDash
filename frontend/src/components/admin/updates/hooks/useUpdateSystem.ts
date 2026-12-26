import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import {
  getUpdateErrorCode,
  updateApiFetch,
  type UpdateInfo,
  type UpdateSettings,
  type UpdateSystemStatus,
} from './updateApi';

export type {
  UpdateInfo,
  UpdatePhase,
  UpdateProgress,
  UpdateRequestInfo,
  WorkerStatus,
  UpdateSettings,
  UpdateSystemStatus,
} from './updateApi';

const subscribeNoop = () => () => {};
const getTokenSnapshot = () => {
  try {
    return localStorage.getItem('auth_token');
  } catch (storageErr) {
    console.warn('[useUpdateSystem] failed to read auth token', storageErr);
    return null;
  }
};
const getTokenServerSnapshot = () => undefined as string | null | undefined;

export function useUpdateSystem() {
  const t = useTranslations('AdminUpdates');
  const tErrorBackend = useTranslations('BackendErrors');

  const storedToken = useSyncExternalStore(subscribeNoop, getTokenSnapshot, getTokenServerSnapshot);
  const tokenLoaded = storedToken !== undefined;
  const token = storedToken ?? null;
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [statusData, setStatusData] = useState<UpdateSystemStatus | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const prevStatusRef = useRef<string | undefined>(undefined);

  const describeError = useCallback((errKey: string, fallback: string) => {
    if (errKey === 'ERR_UPDATE_WORKER_UNAVAILABLE') return t('workerUnavailable');
    if (errKey === 'ERR_UPDATE_IN_PROGRESS') return t('updateInProgress');
    if (errKey === 'ERR_UPDATE_NOT_NEEDED') return t('alreadyUpToDate');
    if (errKey === 'ERR_UPDATE_STATE_DIR_UNWRITABLE') return t('stateDirUnwritable');
    if (errKey === 'ERR_UPDATE_INVALID_VERSION') return t('invalidVersion');
    if (tErrorBackend.has(errKey)) return tErrorBackend(errKey);
    return fallback;
  }, [t, tErrorBackend]);

  useEffect(() => {
    if (!tokenLoaded) return;
    let active = true;

    const load = async () => {
      if (!token) {
        if (active) setIsInitializing(false);
        return;
      }
      try {
        const [statusResult, infoResult] = await Promise.allSettled([
          updateApiFetch<UpdateSystemStatus>('/api/admin/updates/status', token, { cache: 'no-store' }),
          updateApiFetch<UpdateInfo>('/api/admin/updates/check', token),
        ]);
        if (!active) return;
        if (statusResult.status === 'fulfilled' && statusResult.value) {
          setStatusData(statusResult.value);
        }
        if (infoResult.status === 'fulfilled' && infoResult.value) {
          setUpdateInfo(infoResult.value);
        }
        if (statusResult.status === 'rejected' || infoResult.status === 'rejected') {
          const reason = statusResult.status === 'rejected'
            ? statusResult.reason
            : infoResult.status === 'rejected'
              ? infoResult.reason
              : null;
          setError(describeError(getUpdateErrorCode(reason), t('failedToCheckUpdates')));
        } else {
          setError(null);
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [tokenLoaded, token, describeError, t]);

  const activeStatus = statusData?.update?.status;
  const isUpdateActive = activeStatus === 'queued' || activeStatus === 'running';

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = activeStatus;
    if (token && (prev === 'queued' || prev === 'running') && activeStatus === 'completed') {
      updateApiFetch<UpdateInfo>('/api/admin/updates/check?refresh=1', token)
        .then((info) => {
          if (info) setUpdateInfo(info);
        })
        .catch((refreshErr) => {
          console.warn('[useUpdateSystem] post-update refresh failed', refreshErr);
        });
    }
  }, [activeStatus, token]);

  useEffect(() => {
    if (!token || !isUpdateActive) return;
    let active = true;

    const poll = async () => {
      try {
        const status = await updateApiFetch<UpdateSystemStatus>('/api/admin/updates/status', token, { cache: 'no-store' });
        if (!active || !status) return;
        setStatusData(status);
      } catch (pollErr) {
        console.warn('[useUpdateSystem] polling while restarting', pollErr);
      }
    };

    const timer = window.setInterval(() => {
      void poll();
    }, 3000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [token, isUpdateActive]);

  const checkForUpdates = useCallback(async () => {
    setIsChecking(true);
    setError(null);
    setActionError(null);

    try {
      const info = await updateApiFetch<UpdateInfo>('/api/admin/updates/check?refresh=1', token);
      if (info) setUpdateInfo(info);
      try {
        const status = await updateApiFetch<UpdateSystemStatus>('/api/admin/updates/status', token, { cache: 'no-store' });
        if (status) setStatusData(status);
      } catch (statusErr) {
        console.warn('[useUpdateSystem] status refresh skipped', statusErr);
      }
    } catch (err: unknown) {
      setError(describeError(getUpdateErrorCode(err), t('failedToCheckUpdates')));
    } finally {
      setIsChecking(false);
    }
  }, [token, t, describeError]);

  const saveSettings = useCallback(async (patch: Partial<Pick<UpdateSettings, 'autoUpdateEnabled'>>) => {
    setIsSavingSettings(true);
    setActionError(null);

    try {
      const updated = await updateApiFetch<UpdateSettings>('/api/admin/updates/settings', token, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (updated) {
        setStatusData((prev) => (prev ? { ...prev, settings: updated } : prev));
      }
      return updated;
    } catch (err: unknown) {
      setActionError(describeError(getUpdateErrorCode(err), t('failedToSaveSettings')));
      throw err;
    } finally {
      setIsSavingSettings(false);
    }
  }, [token, t, describeError]);

  const applyUpdate = useCallback(async (targetVersion: string) => {
    setIsApplying(true);
    setActionError(null);
    setError(null);

    try {
      const result = await updateApiFetch<{ queued: boolean }>('/api/admin/updates/apply', token, {
        method: 'POST',
        body: JSON.stringify({ targetVersion }),
      });
      if (!result?.queued) {
        throw new Error('ERR_UPDATE_APPLY_FAILED');
      }

      try {
        const status = await updateApiFetch<UpdateSystemStatus>('/api/admin/updates/status', token, { cache: 'no-store' });
        if (status) setStatusData(status);
      } catch (statusErr) {
        console.warn('[useUpdateSystem] optimistic queued fallback', statusErr);
        const now = new Date().toISOString();
        setStatusData((prev) => (prev ? {
          ...prev,
          update: {
            ...prev.update,
            status: 'queued',
            step: 'queued',
            progress: 5,
            message: '',
            targetVersion,
            fromVersion: prev.currentVersion,
            source: 'manual',
            requestedAt: now,
            startedAt: null,
            finishedAt: null,
            updatedAt: now,
            error: null,
            logTail: null,
          },
        } : prev));
      }
    } catch (err: unknown) {
      setActionError(describeError(getUpdateErrorCode(err), t('failedToApplyUpdate')));
      throw err;
    } finally {
      setIsApplying(false);
    }
  }, [token, t, describeError]);

  return {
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
  };
}
