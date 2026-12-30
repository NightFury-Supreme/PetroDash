"use client";

import { useState, useCallback, useEffect, useRef } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { registerClientCache } from '@/utils/clientCaches';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';

export interface PurgeIncludeReasons {
  manual: boolean;
  renewalExpired: boolean;
  accountBanned: boolean;
  compliance: boolean;
}

export interface ServerPurgeConfig {
  enabled: boolean;
  afterHours: number;
  includeReasons: PurgeIncludeReasons;
  notifyOwners: boolean;
  lastAutoPurgeAt: string | null;
  lastAutoPurgeCount: number;
}

export interface PurgeSummary {
  totalServers: number;
  suspendedServers: number;
  eligibleSuspendedServers: number;
  eligibleMissingTimestamp: number;
}

export interface PurgeOverview {
  serverPurge: ServerPurgeConfig;
  summary: PurgeSummary;
}

export interface RunPurgePayload {
  target: 'suspended' | 'all';
  respectTimer?: boolean;
  confirmText: string;
}

export interface RunPurgeResult {
  ok: boolean;
  target: 'suspended' | 'all';
  matchedCount: number;
  deletedCount: number;
  failedCount: number;
  skippedCount: number;
  pendingPanelDeletions: number;
  failedServers: Array<{ publicId: string; name: string; error: string }>;
  overview: PurgeOverview;
}

let memoryCache: PurgeOverview | null = null;
let inFlightPromise: Promise<PurgeOverview> | null = null;

registerClientCache(() => {
  memoryCache = null;
  inFlightPromise = null;
});

export function useServerPurge() {
  const isMountedRef = useRef(true);
  const [data, setData] = useState<PurgeOverview | null>(() => memoryCache);
  const [loading, setLoading] = useState<boolean>(() => !memoryCache);
  const [saving, setSaving] = useState<boolean>(false);
  const [running, setRunning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const { showSuccess, showError } = useToast();
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');

  const translateErr = useCallback((err: unknown, fallback = 'ERR_SETTINGS_SAVE_FAILED') => {
    const code = err instanceof Error ? err.message : fallback;
    if (tErrorBackend.has(code)) return tErrorBackend(code);
    if (t.has(code)) return t(code);
    return code || tCommon('error');
  }, [t, tCommon, tErrorBackend]);

  const fetchOverview = useCallback(async (force = false): Promise<PurgeOverview> => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) throw new Error('ERR_UNAUTHORIZED');

    if (force || !inFlightPromise) {
      const reqPromise = (async () => {
        const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/settings/purge`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
          noDedup: force,
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(extractApiErrorCode(body, 'ERR_SETTINGS_LOAD_FAILED'));
        }
        memoryCache = body as PurgeOverview;
        return memoryCache;
      })().finally(() => {
        inFlightPromise = null;
      });
      inFlightPromise = reqPromise;
    }

    return inFlightPromise;
  }, []);

  const reload = useCallback(async (force = true) => {
    if (force || !memoryCache) setLoading(true);
    setError(null);
    try {
      const next = await fetchOverview(force);
      if (isMountedRef.current) setData(next);
    } catch (err: unknown) {
      if (isMountedRef.current) {
        setError(err instanceof Error ? err.message : 'ERR_SETTINGS_LOAD_FAILED');
      }
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, [fetchOverview]);

  const savePurge = useCallback(async (patch: Partial<ServerPurgeConfig>, successMsg?: string) => {
    setSaving(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!token) throw new Error('ERR_UNAUTHORIZED');

      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/settings/purge`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ serverPurge: patch }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractApiErrorCode(body, 'ERR_SETTINGS_SAVE_FAILED'));
      }
      memoryCache = body as PurgeOverview;
      if (isMountedRef.current) {
        setData(memoryCache);
        setError(null);
      }
      if (successMsg) showSuccess(successMsg);
      return memoryCache;
    } catch (err: unknown) {
      showError(translateErr(err, 'ERR_SETTINGS_SAVE_FAILED'));
      throw err;
    } finally {
      if (isMountedRef.current) setSaving(false);
    }
  }, [showSuccess, showError, translateErr]);

  const runPurge = useCallback(async (payload: RunPurgePayload): Promise<RunPurgeResult> => {
    setRunning(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!token) throw new Error('ERR_UNAUTHORIZED');

      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/settings/purge/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractApiErrorCode(body, 'ERR_PURGE_FAILED'));
      }
      const result = body as RunPurgeResult;
      if (result.overview) {
        memoryCache = result.overview;
        if (isMountedRef.current) setData(result.overview);
      }
      showSuccess(t('purgeRunCompleted', {
        deleted: result.deletedCount,
        skipped: result.skippedCount,
        failed: result.failedCount,
      }));
      return result;
    } catch (err: unknown) {
      showError(translateErr(err, 'ERR_PURGE_FAILED'));
      throw err;
    } finally {
      if (isMountedRef.current) setRunning(false);
    }
  }, [showSuccess, showError, translateErr, t]);

  useEffect(() => {
    isMountedRef.current = true;
    if (memoryCache) return;
    fetchOverview(false)
      .then((next) => {
        if (isMountedRef.current) {
          setData(next);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (isMountedRef.current) {
          setError(err instanceof Error ? err.message : 'ERR_SETTINGS_LOAD_FAILED');
        }
      })
      .finally(() => {
        if (isMountedRef.current) setLoading(false);
      });
    return () => {
      isMountedRef.current = false;
    };
  }, [fetchOverview]);

  return {
    data,
    loading,
    saving,
    running,
    error,
    reload,
    savePurge,
    runPurge,
  };
}
