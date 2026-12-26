'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { registerClientCache } from '@/utils/clientCaches';
import { useToast } from '@/components/ui/ToastProvider';

export interface ActivityLogItem {
  id: string;
  action: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
  meta?: Record<string, unknown>;
  success?: boolean;
}

interface CachedActivityLogs {
  logs: ActivityLogItem[];
  total: number;
  pages: number;
}

const memoryCache: Record<string, CachedActivityLogs> = {};
const inFlightFetches: Record<string, Promise<CachedActivityLogs | null>> = {};

export function clearActivityLogsCache(): void {
  for (const k of Object.keys(memoryCache)) {
    delete memoryCache[k];
  }
  for (const k of Object.keys(inFlightFetches)) {
    delete inFlightFetches[k];
  }
}

registerClientCache(clearActivityLogsCache);

export interface UseActivityLogsResult {
  logs: ActivityLogItem[];
  loading: boolean;
  page: number;
  setPage: (page: number | ((prev: number) => number)) => void;
  totalPages: number;
  totalLogs: number;
  refetch: (options?: { force?: boolean }) => Promise<void>;
}

export function useActivityLogs(limit: number = 10): UseActivityLogsResult {
  const tErrorBackend = useTranslations('BackendErrors');
  const tCommon = useTranslations('Common');
  const { showError } = useToast();

  const showErrorRef = useRef(showError);
  const tErrorBackendRef = useRef(tErrorBackend);
  const tCommonRef = useRef(tCommon);
  useEffect(() => {
    showErrorRef.current = showError;
    tErrorBackendRef.current = tErrorBackend;
    tCommonRef.current = tCommon;
  }, [showError, tErrorBackend, tCommon]);

  const [page, setPage] = useState(1);
  const cacheKey = `${page}:${limit}`;
  const cached = memoryCache[cacheKey];

  const [logs, setLogs] = useState<ActivityLogItem[]>(() => cached?.logs ?? []);
  const [totalLogs, setTotalLogs] = useState<number>(() => cached?.total ?? 0);
  const [totalPages, setTotalPages] = useState<number>(() => cached?.pages ?? 1);
  const [loading, setLoading] = useState<boolean>(() => !cached);

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handlePageChange = useCallback((newPage: number | ((prev: number) => number)) => {
    setPage((prev) => {
      const resolved = typeof newPage === 'function' ? newPage(prev) : newPage;
      const cachedPage = memoryCache[`${resolved}:${limit}`];
      if (cachedPage) {
        setLogs(cachedPage.logs);
        setTotalLogs(cachedPage.total);
        setTotalPages(cachedPage.pages);
        setLoading(false);
      } else {
        setLoading(true);
      }
      return resolved;
    });
  }, [limit]);

  const requestLogs = useCallback(
    async (key: string): Promise<{ kind: 'ok'; result: CachedActivityLogs | null } | { kind: 'error'; message: string }> => {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      try {
        if (!inFlightFetches[key]) {
          inFlightFetches[key] = (async () => {
            const res = await fetchWithRetry(createApiUrl(`/api/activity?page=${page}&limit=${limit}`).toString(), {
              headers: {
                Authorization: `Bearer ${token || ''}`,
                'Cache-Control': 'no-cache',
                Pragma: 'no-cache',
              },
            });
            const data = await res.json().catch((err) => {
              console.error('Failed to parse activity logs response:', err);
              return {};
            });
            if (!res.ok) {
              const errCode = extractApiErrorCode(data, 'ERR_ACTIVITY_FETCH_FAILED');
              const msg = tErrorBackendRef.current.has(errCode)
                ? tErrorBackendRef.current(errCode)
                : data?.message || tCommonRef.current('somethingWentWrong');
              throw new Error(msg);
            }
            if (data.success) {
              const result: CachedActivityLogs = {
                logs: Array.isArray(data.data) ? data.data : [],
                total: Number(data.pagination?.total) || 0,
                pages: Number(data.pagination?.pages) || 1,
              };
              memoryCache[key] = result;
              return result;
            }
            return null;
          })().finally(() => {
            delete inFlightFetches[key];
          });
        }
        const result = await inFlightFetches[key];
        return { kind: 'ok', result };
      } catch (e: unknown) {
        return { kind: 'error', message: e instanceof Error ? e.message : tCommonRef.current('error') };
      }
    },
    [page, limit]
  );

  const applyLogsResult = useCallback((outcome: { kind: 'ok'; result: CachedActivityLogs | null } | { kind: 'error'; message: string }) => {
    if (!isMountedRef.current) return;
    if (outcome.kind === 'ok' && outcome.result) {
      setLogs(outcome.result.logs);
      setTotalLogs(outcome.result.total);
      setTotalPages(outcome.result.pages);
    } else if (outcome.kind === 'error') {
      showErrorRef.current(
        tErrorBackendRef.current.has(outcome.message)
          ? tErrorBackendRef.current(outcome.message)
          : outcome.message || tCommonRef.current('error')
      );
    }
    setLoading(false);
  }, []);

  const fetchLogs = useCallback(
    async (options?: { force?: boolean }) => {
      const key = `${page}:${limit}`;
      if (options?.force) {
        clearActivityLogsCache();
      }

      const currentCached = memoryCache[key];
      if (currentCached && !options?.force) {
        setLogs(currentCached.logs);
        setTotalLogs(currentCached.total);
        setTotalPages(currentCached.pages);
        setLoading(false);
      } else {
        setLoading(true);
      }

      applyLogsResult(await requestLogs(key));
    },
    [page, limit, requestLogs, applyLogsResult]
  );

  useEffect(() => {
    let active = true;
    const key = `${page}:${limit}`;
    void requestLogs(key).then((outcome) => {
      if (active) applyLogsResult(outcome);
    });
    return () => {
      active = false;
    };
  }, [page, limit, requestLogs, applyLogsResult]);

  return {
    logs,
    loading,
    page,
    setPage: handlePageChange,
    totalPages,
    totalLogs,
    refetch: fetchLogs,
  };
}
