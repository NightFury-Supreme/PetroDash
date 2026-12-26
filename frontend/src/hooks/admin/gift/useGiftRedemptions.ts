import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { registerClientCache } from '@/utils/clientCaches';

export interface RedemptionRecord {
  user: {
    id?: string;
    username?: string;
    email?: string;
    profilePicture?: string;
  };
  redeemedAt: string;
}

interface RedemptionsCacheEntry {
  code: string;
  redemptions: RedemptionRecord[];
  pagination: { page: number; totalPages: number; total: number };
  timestamp: number;
}

const redemptionsCache = new Map<string, RedemptionsCacheEntry>();

registerClientCache(() => {
  redemptionsCache.clear();
});

export function useGiftRedemptions(giftId: string | null) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [redemptions, setRedemptions] = useState<RedemptionRecord[]>([]);
  const [giftCode, setGiftCode] = useState<string>('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const resolvedGiftId = typeof giftId === 'string' ? giftId.trim() : null;
  const [prevGiftId, setPrevGiftId] = useState(resolvedGiftId);
  if (prevGiftId !== resolvedGiftId) {
    setPrevGiftId(resolvedGiftId);
    setCurrentPage(1);
    setError(null);
    if (!resolvedGiftId) {
      setRedemptions([]);
      setGiftCode('');
      setLoading(false);
    }
  }

  const loadedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<{ kind: 'ok'; entry: RedemptionsCacheEntry } | { kind: 'error'; message: string }> } | null>(null);

  const requestRedemptions = useCallback(async (page: number, force = false): Promise<
    { kind: 'ok'; entry: RedemptionsCacheEntry } | { kind: 'error'; message: string } | { kind: 'skipped' }
  > => {
    if (!resolvedGiftId) return { kind: 'skipped' };
    const key = `${resolvedGiftId}:${page}`;

    if (!force) {
      const cached = redemptionsCache.get(key);
      if (cached && Date.now() - cached.timestamp < 30000) {
        return { kind: 'ok', entry: cached };
      }
    }

    if (inFlightRef.current?.key === key) {
      return inFlightRef.current.promise;
    }

    const promise = (async (): Promise<{ kind: 'ok'; entry: RedemptionsCacheEntry } | { kind: 'error'; message: string }> => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        const res = await fetchWithRetry(
          `${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/gifts/${encodeURIComponent(resolvedGiftId)}/redemptions?page=${page}&limit=10`,
          { headers: { Authorization: `Bearer ${token}` } }
        );

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { kind: 'error', message: extractApiErrorCode(data, 'ERR_GIFT_NOT_FOUND') };
        }

        const entry: RedemptionsCacheEntry = {
          code: data.code || '',
          redemptions: data.redemptions || [],
          pagination: data.pagination || { page: 1, totalPages: 1, total: 0 },
          timestamp: Date.now(),
        };

        redemptionsCache.set(key, entry);
        return { kind: 'ok', entry };
      } catch (e: unknown) {
        return { kind: 'error', message: e instanceof Error ? e.message : 'ERR_INTERNAL_SERVER_ERROR' };
      } finally {
        if (inFlightRef.current?.key === key) {
          inFlightRef.current = null;
        }
      }
    })();

    inFlightRef.current = { key, promise };
    return promise;
  }, [resolvedGiftId]);

  const applyResult = useCallback((key: string, result: { kind: 'ok'; entry: RedemptionsCacheEntry } | { kind: 'error'; message: string } | { kind: 'skipped' }) => {
    if (result.kind === 'ok') {
      setGiftCode(result.entry.code);
      setRedemptions(result.entry.redemptions);
      setPagination(result.entry.pagination);
      setError(null);
      loadedKeyRef.current = key;
    } else if (result.kind === 'error') {
      setError(result.message);
    }
    setLoading(false);
  }, []);

  const loadRedemptions = useCallback(async (page: number, force = false) => {
    if (!resolvedGiftId) return;
    const key = `${resolvedGiftId}:${page}`;
    const cached = !force ? redemptionsCache.get(key) : null;
    if (!cached || Date.now() - cached.timestamp >= 30000) {
      setLoading(true);
      setError(null);
    }
    const result = await requestRedemptions(page, force);
    applyResult(key, result);
  }, [resolvedGiftId, requestRedemptions, applyResult]);

  useEffect(() => {
    if (!resolvedGiftId) {
      loadedKeyRef.current = null;
      return;
    }
    const key = `${resolvedGiftId}:${currentPage}`;
    const cached = redemptionsCache.get(key);
    if (loadedKeyRef.current === key && cached && Date.now() - cached.timestamp < 30000) return;
    let active = true;
    void requestRedemptions(currentPage, false).then((result) => {
      if (active) applyResult(key, result);
    });
    return () => {
      active = false;
    };
  }, [resolvedGiftId, currentPage, requestRedemptions, applyResult]);

  useEffect(() => {
    const handleRefresh = () => {
      redemptionsCache.clear();
      if (resolvedGiftId) loadRedemptions(currentPage, true);
    };
    window.addEventListener('admin:gifts:refresh', handleRefresh);
    window.addEventListener('gifts:refresh', handleRefresh);
    window.addEventListener('user:refresh', handleRefresh);
    return () => {
      window.removeEventListener('admin:gifts:refresh', handleRefresh);
      window.removeEventListener('gifts:refresh', handleRefresh);
      window.removeEventListener('user:refresh', handleRefresh);
    };
  }, [resolvedGiftId, currentPage, loadRedemptions]);

  return {
    redemptions,
    giftCode,
    loading,
    error,
    currentPage,
    setCurrentPage,
    pagination,
    refresh: () => loadRedemptions(currentPage, true),
  };
}
