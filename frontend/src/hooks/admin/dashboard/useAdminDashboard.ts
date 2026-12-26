import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from '@/i18n/routing';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { registerClientCache } from '@/utils/clientCaches';
import type { AdminStatsResponse } from './adminDashboard.types';

const memoryCache = new Map<string, { data: AdminStatsResponse; timestamp: number }>();
const inFlightPromises = new Map<string, Promise<AdminStatsResponse>>();
const CACHE_TTL_MS = 60000;

registerClientCache(() => {
  memoryCache.clear();
  inFlightPromises.clear();
});

export function useAdminDashboard(range: string) {
  const router = useRouter();
  const routerRef = useRef(router);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState<AdminStatsResponse | null>(() => memoryCache.get(range)?.data || null);
  const [error, setError] = useState<string | null>(null);
  const [prevRange, setPrevRange] = useState(range);
  if (prevRange !== range) {
    setPrevRange(range);
    const cached = memoryCache.get(range);
    if (cached) {
      setStats(cached.data);
      setError(null);
      setRefreshing(false);
    } else {
      setRefreshing(true);
      setError(null);
    }
  }

  const mountedRef = useRef(true);
  const loadedRangeRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const requestStats = useCallback(async (force = false): Promise<
    { kind: 'ok'; data: AdminStatsResponse } | { kind: 'redirect' } | { kind: 'error'; message: string }
  > => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) {
      const redirect = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/admin';
      routerRef.current.replace(`/login?redirect=${encodeURIComponent(redirect)}`);
      return { kind: 'redirect' };
    }

    const cached = memoryCache.get(range);
    const isFresh = cached && (Date.now() - cached.timestamp < CACHE_TTL_MS);

    if (!force && isFresh) {
      return { kind: 'ok', data: cached.data };
    }

    if (!force && inFlightPromises.has(range)) {
      try {
        const promisedData = await inFlightPromises.get(range)!;
        return { kind: 'ok', data: promisedData };
      } catch (err: unknown) {
        return { kind: 'error', message: err instanceof Error ? err.message : 'ERR_STATS_FETCH_FAILED' };
      }
    }

    const fetchPromise = (async () => {
      try {
        const base = process.env.NEXT_PUBLIC_API_BASE || '';
        const url = `${base}/api/admin/stats?range=${range}${force ? '&refresh=true' : ''}`;
        const r = await fetchWithRetry(url, {
          headers: { Authorization: `Bearer ${token}` }
        });

        if (r.status === 401) {
          if (typeof window !== 'undefined') {
            localStorage.removeItem('auth_token');
          }
          const redirect = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/admin';
          routerRef.current.replace(`/login?redirect=${encodeURIComponent(redirect)}`);
          throw new Error('ERR_UNAUTHORIZED');
        }

        if (r.status === 403) {
          routerRef.current.replace('/dashboard');
          throw new Error('ERR_FORBIDDEN');
        }

        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          throw new Error(extractApiErrorCode(d, 'ERR_STATS_FETCH_FAILED'));
        }

        const data = d as AdminStatsResponse;
        memoryCache.set(range, { data, timestamp: Date.now() });
        return data;
      } finally {
        inFlightPromises.delete(range);
      }
    })();

    inFlightPromises.set(range, fetchPromise);

    try {
      const data = await fetchPromise;
      return { kind: 'ok', data };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'ERR_STATS_FETCH_FAILED';
      if (message === 'ERR_UNAUTHORIZED' || message === 'ERR_FORBIDDEN') {
        return { kind: 'redirect' };
      }
      return { kind: 'error', message };
    }
  }, [range]);

  const applyResult = useCallback((result: { kind: 'ok'; data: AdminStatsResponse } | { kind: 'redirect' } | { kind: 'error'; message: string }) => {
    if (!mountedRef.current) return;
    if (result.kind === 'ok') {
      setStats(result.data);
      setError(null);
      loadedRangeRef.current = range;
    } else if (result.kind === 'error') {
      setError(result.message);
    }
    setRefreshing(false);
  }, [range]);

  const fetchStats = useCallback(async (force = false) => {
    if (mountedRef.current) {
      const cached = memoryCache.get(range);
      const isFresh = cached && (Date.now() - cached.timestamp < CACHE_TTL_MS);
      if (force || !isFresh) {
        setRefreshing(true);
        setError(null);
      }
    }
    const result = await requestStats(force);
    applyResult(result);
  }, [range, requestStats, applyResult]);

  useEffect(() => {
    const cached = memoryCache.get(range);
    if (loadedRangeRef.current === range && cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
      return;
    }
    let active = true;
    void requestStats(false).then((result) => {
      if (active) applyResult(result);
    });
    return () => {
      active = false;
    };
  }, [range, requestStats, applyResult]);

  return {
    stats,
    error,
    refreshing,
    refresh: (force = true) => fetchStats(force),
  };
}
