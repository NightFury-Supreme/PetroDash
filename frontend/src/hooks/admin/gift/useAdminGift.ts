import { useState, useCallback, useEffect, useRef } from 'react';
import { useRouter } from '@/i18n/routing';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { registerClientCache } from '@/utils/clientCaches';
import type { AdminGiftItem, GiftPagination, GiftListResponse } from '@/components/admin/gifts/types';

interface CacheEntry {
  data: GiftListResponse;
  timestamp: number;
}

const CACHE_TTL_MS = 60000;
const memoryCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<GiftListResponse>>();

registerClientCache(() => {
  memoryCache.clear();
  inFlightRequests.clear();
});

export function invalidateAdminGiftsCache() {
  memoryCache.clear();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('admin:gifts:refresh'));
  }
}

export function useAdminGift(currentPage: number, query: string, tab: string, sortBy: string) {
  const router = useRouter();
  const routerRef = useRef(router);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const currentKey = `${currentPage}:${query.trim()}:${tab}:${sortBy}`;

  const [gifts, setGifts] = useState<AdminGiftItem[]>(() => memoryCache.get(currentKey)?.data.gifts ?? []);
  const [pagination, setPagination] = useState<GiftPagination>(() => {
    const cached = memoryCache.get(currentKey);
    return cached
      ? { page: cached.data.page, totalPages: cached.data.totalPages, total: cached.data.total }
      : { page: 1, totalPages: 1, total: 0 };
  });
  const [loading, setLoading] = useState<boolean>(() => !memoryCache.has(currentKey));
  const [error, setError] = useState<string | null>(null);

  const [prevKey, setPrevKey] = useState(currentKey);
  if (prevKey !== currentKey) {
    setPrevKey(currentKey);
    const cached = memoryCache.get(currentKey);
    if (cached) {
      setGifts(cached.data.gifts);
      setPagination({
        page: cached.data.page,
        totalPages: cached.data.totalPages,
        total: cached.data.total,
      });
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
  }

  const loadedKeyRef = useRef<string | null>(null);

  const requestGifts = useCallback(async (options?: { force?: boolean }): Promise<
    { kind: 'ok'; data: GiftListResponse } | { kind: 'redirect' } | { kind: 'error'; message: string }
  > => {
    const key = `${currentPage}:${query.trim()}:${tab}:${sortBy}`;

    if (!options?.force) {
      const cached = memoryCache.get(key);
      if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return { kind: 'ok', data: cached.data };
      }
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) {
      const redirect = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/admin/gift';
      routerRef.current.replace(`/login?redirect=${encodeURIComponent(redirect)}`);
      return { kind: 'redirect' };
    }

    let requestPromise = inFlightRequests.get(key);
    if (!requestPromise) {
      const url = createApiUrl('/api/admin/gifts');
      url.searchParams.set('page', currentPage.toString());
      url.searchParams.set('limit', '10');
      url.searchParams.set('tab', tab);
      url.searchParams.set('sort', sortBy);
      if (query.trim()) url.searchParams.set('search', query.trim());

      requestPromise = (async () => {
        const res = await fetchWithRetry(url.toString(), {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.status === 401) {
          if (typeof window !== 'undefined') localStorage.removeItem('auth_token');
          const redirect = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/admin/gift';
          routerRef.current.replace(`/login?redirect=${encodeURIComponent(redirect)}`);
          throw new Error('ERR_UNAUTHORIZED');
        }

        if (res.status === 403) {
          routerRef.current.replace('/dashboard');
          throw new Error('ERR_FORBIDDEN');
        }

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(extractApiErrorCode(errData, 'ERR_GIFT_NOT_FOUND'));
        }

        const rawData = await res.json().catch(() => ({ gifts: [], total: 0, page: 1, limit: 10, totalPages: 1 }));
        const responseData: GiftListResponse = Array.isArray(rawData)
          ? { gifts: rawData, total: rawData.length, page: 1, limit: 10, totalPages: 1 }
          : {
              gifts: rawData.gifts || [],
              total: rawData.total || 0,
              page: rawData.page || 1,
              limit: rawData.limit || 10,
              totalPages: rawData.totalPages || 1,
            };

        memoryCache.set(key, { data: responseData, timestamp: Date.now() });
        return responseData;
      })().finally(() => {
        inFlightRequests.delete(key);
      });

      inFlightRequests.set(key, requestPromise);
    }

    try {
      const d = await requestPromise;
      return { kind: 'ok', data: d };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'ERR_UNKNOWN';
      if (errMsg === 'ERR_UNAUTHORIZED' || errMsg === 'ERR_FORBIDDEN') {
        return { kind: 'redirect' };
      }
      return { kind: 'error', message: errMsg };
    }
  }, [currentPage, query, tab, sortBy]);

  const applyResult = useCallback((key: string, result: { kind: 'ok'; data: GiftListResponse } | { kind: 'redirect' } | { kind: 'error'; message: string }) => {
    if (result.kind === 'ok') {
      setGifts(result.data.gifts);
      setPagination({
        page: result.data.page,
        totalPages: result.data.totalPages,
        total: result.data.total,
      });
      setError(null);
      loadedKeyRef.current = key;
    } else if (result.kind === 'error') {
      setError(result.message);
    }
    setLoading(false);
  }, []);

  const fetchGifts = useCallback(async (options?: { force?: boolean }) => {
    if (!memoryCache.has(currentKey)) {
      setLoading(true);
    }
    setError(null);
    const result = await requestGifts(options);
    applyResult(currentKey, result);
  }, [currentKey, requestGifts, applyResult]);

  useEffect(() => {
    const cached = memoryCache.get(currentKey);
    if (loadedKeyRef.current === currentKey && cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return;
    }
    let active = true;
    void requestGifts().then((result) => {
      if (active) applyResult(currentKey, result);
    });
    return () => {
      active = false;
    };
  }, [currentKey, requestGifts, applyResult]);

  useEffect(() => {
    const handleRefresh = () => {
      memoryCache.clear();
      fetchGifts({ force: true });
    };
    window.addEventListener('admin:gifts:refresh', handleRefresh);
    window.addEventListener('gifts:refresh', handleRefresh);
    window.addEventListener('user:refresh', handleRefresh);
    return () => {
      window.removeEventListener('admin:gifts:refresh', handleRefresh);
      window.removeEventListener('gifts:refresh', handleRefresh);
      window.removeEventListener('user:refresh', handleRefresh);
    };
  }, [fetchGifts]);

  return { gifts, pagination, loading, error, fetchGifts, setLoading };
}
