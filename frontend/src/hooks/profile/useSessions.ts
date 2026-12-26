"use client";

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from '@/i18n/routing';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { registerClientCache } from '@/utils/clientCaches';
import type { SessionItem } from './useProfile.types';

let sessionsMemoryCache: SessionItem[] | null = null;
let inFlightPromise: Promise<SessionItem[]> | null = null;

export function getCachedSessionsSync(): SessionItem[] | null {
  return sessionsMemoryCache;
}

export function updateCachedSessions(
  updater: (prev: SessionItem[]) => SessionItem[]
): void {
  if (sessionsMemoryCache) {
    sessionsMemoryCache = updater(sessionsMemoryCache);
  }
}

export function clearSessionsCache(): void {
  sessionsMemoryCache = null;
  inFlightPromise = null;
}

registerClientCache(clearSessionsCache);

export function useSessions() {
  const router = useRouter();
  const routerRef = useRef(router);
  const [sessions, setSessions] = useState<SessionItem[]>(() => sessionsMemoryCache || []);
  const [loading, setLoading] = useState<boolean>(() => sessionsMemoryCache === null);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const requestSessions = useCallback(async (force = false): Promise<
    { kind: 'ok'; list: SessionItem[] } | { kind: 'redirect' } | { kind: 'error'; message: string }
  > => {
    if (!force && sessionsMemoryCache !== null) {
      return { kind: 'ok', list: sessionsMemoryCache };
    }

    if (inFlightPromise) {
      try {
        return { kind: 'ok', list: await inFlightPromise };
      } catch (err) {
        return { kind: 'error', message: err instanceof Error ? err.message : 'ERR_SESSIONS_FETCH_FAILED' };
      }
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) {
      return { kind: 'ok', list: [] };
    }

    const requestRef: { current?: Promise<SessionItem[]> } = {};
    const request = (async () => {
      try {
        const res = await fetchWithRetry(createApiUrl('/api/auth/sessions').toString(), {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.status === 401 && typeof window !== 'undefined') {
          localStorage.removeItem('auth_token');
          const redirect = window.location.pathname + window.location.search;
          routerRef.current.replace(`/login?redirect=${encodeURIComponent(redirect)}`);
          return [];
        }

        if (!res.ok) {
          const body = await res.json().catch((err) => {
            console.error('Failed to parse sessions error response:', err);
            return {};
          });
          throw new Error(extractApiErrorCode(body, 'ERR_SESSIONS_FETCH_FAILED'));
        }

        const data = await res.json();
        const sessionList: SessionItem[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.sessions)
          ? data.sessions
          : [];

        sessionsMemoryCache = sessionList;
        return sessionList;
      } finally {
        if (inFlightPromise === requestRef.current) inFlightPromise = null;
      }
    })();

    requestRef.current = request;
    inFlightPromise = request;
    try {
      return { kind: 'ok', list: await request };
    } catch (err) {
      return { kind: 'error', message: err instanceof Error ? err.message : 'ERR_SESSIONS_FETCH_FAILED' };
    }
  }, []);

  const applySessionsResult = useCallback((result: { kind: 'ok'; list: SessionItem[] } | { kind: 'redirect' } | { kind: 'error'; message: string }): SessionItem[] => {
    if (result.kind === 'ok') {
      if (mountedRef.current) {
        setSessions(result.list);
        setError(null);
        setLoading(false);
      }
      return result.list;
    }
    if (result.kind === 'error') {
      if (mountedRef.current) {
        setError(result.message);
        if (!sessionsMemoryCache) setSessions([]);
        setLoading(false);
      }
      return sessionsMemoryCache || [];
    }
    if (mountedRef.current) setLoading(false);
    return [];
  }, []);

  const fetchSessions = useCallback(async (force = false): Promise<SessionItem[]> => {
    if ((force || sessionsMemoryCache === null) && mountedRef.current) {
      if (sessionsMemoryCache === null) setLoading(true);
    }
    setError(null);
    return applySessionsResult(await requestSessions(force));
  }, [requestSessions, applySessionsResult]);

  const revokeSession = useCallback(async (id: string): Promise<void> => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    const res = await fetchWithRetry(createApiUrl(`/api/auth/sessions/${encodeURIComponent(id)}`).toString(), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token || ''}` },
    });

    if (!res.ok) {
      const data = await res.json().catch((err) => {
        console.error('Failed to parse revoke session error response:', err);
        return {};
      });
      throw new Error(extractApiErrorCode(data, 'ERR_SESSION_REVOKED'));
    }

    updateCachedSessions((prev) => prev.filter((s) => s.id !== id));
    if (mountedRef.current) {
      setSessions((prev) => prev.filter((s) => s.id !== id));
    }
  }, []);

  useEffect(() => {
    let active = true;
    void requestSessions(false).then((result) => {
      if (active) applySessionsResult(result);
    });
    return () => {
      active = false;
    };
  }, [requestSessions, applySessionsResult]);

  return {
    sessions,
    loading,
    error,
    fetchSessions,
    revokeSession,
  };
}
