'use client';

import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { useRouter } from '@/i18n/routing';
import { useLocale } from 'next-intl';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { clearAllClientCaches } from '@/utils/clientCaches';

function clearBanSession() {
  try {
    sessionStorage.removeItem('is_banned');
    sessionStorage.removeItem('ban_reason');
    sessionStorage.removeItem('ban_until');
    sessionStorage.removeItem('ban_username');
  } catch (err) {
    console.warn('Failed to clear ban session keys:', err);
  }
}

function extractUsernameFromJwt(): string {
  try {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return '';
    const parts = token.split('.');
    if (parts.length < 2) return '';
    const payloadStr = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(payloadStr) as { username?: string };
    return typeof payload.username === 'string' ? payload.username : '';
  } catch (err) {
    console.warn('Failed to decode username from JWT:', err);
    return '';
  }
}

async function fetchBanCheck(): Promise<
  | { kind: 'no-token' }
  | { kind: 'ok' }
  | { kind: 'unauthorized' }
  | { kind: 'banned'; reason: string; until: string | null; username: string }
  | { kind: 'error' }
> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  if (!token) return { kind: 'no-token' };
  const base = process.env.NEXT_PUBLIC_API_BASE || '';
  const res = await fetchWithRetry(`${base}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (res.ok) return { kind: 'ok' };
  if (res.status === 403) {
    const d = (await res.json().catch((err) => {
      console.error('Failed to parse banned status response:', err);
      return {};
    })) as { details?: { reason?: string; until?: string | null; username?: string } };
    const reason = d?.details?.reason !== undefined ? String(d.details.reason) : '';
    const until = d?.details?.until !== undefined ? (d.details.until ? String(d.details.until) : null) : null;
    const username = (d?.details?.username ? String(d.details.username) : '') || extractUsernameFromJwt();
    return { kind: 'banned', reason, until, username };
  }
  if (res.status === 401) return { kind: 'unauthorized' };
  return { kind: 'error' };
}

export function useBannedStatus() {
  const router = useRouter();
  const locale = useLocale();

  const [reason, setReason] = useState<string>('');
  const [until, setUntil] = useState<string | null>(null);
  const [username, setUsername] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    void Promise.resolve().then(() => {
      if (!isMountedRef.current) return;
      try {
        const r = sessionStorage.getItem('ban_reason') || '';
        const u = sessionStorage.getItem('ban_until') || null;
        let uname = sessionStorage.getItem('ban_username') || '';

        if (!uname) {
          uname = extractUsernameFromJwt();
        }

        if (r) setReason(r);
        if (u) setUntil(u);
        if (uname) setUsername(uname);
      } catch (err) {
        console.warn('Failed to read ban details from sessionStorage:', err);
      } finally {
        setLoading(false);
      }
    });
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const applyCheckResult = useCallback((result: Awaited<ReturnType<typeof fetchBanCheck>>) => {
    if (result.kind === 'no-token') {
      if (isMountedRef.current) router.replace('/login');
      return;
    }
    if (result.kind === 'ok') {
      clearBanSession();
      if (isMountedRef.current) router.replace('/');
      return;
    }
    if (result.kind === 'banned') {
      if (isMountedRef.current) {
        setReason(result.reason);
        setUntil(result.until);
        if (result.username) setUsername(result.username);
      }
      try {
        sessionStorage.setItem('is_banned', 'true');
        sessionStorage.setItem('ban_reason', result.reason);
        if (result.until) sessionStorage.setItem('ban_until', result.until);
        else sessionStorage.removeItem('ban_until');
        if (result.username) sessionStorage.setItem('ban_username', result.username);
      } catch (err) {
        console.warn('Failed to persist ban details to sessionStorage:', err);
      }
      return;
    }
    if (result.kind === 'unauthorized') {
      try {
        localStorage.removeItem('auth_token');
        clearBanSession();
        clearAllClientCaches();
      } catch (err) {
        console.warn('Failed to clear auth session on 401:', err);
      }
      if (isMountedRef.current) router.replace('/login');
    }
  }, [router]);

  const check = useCallback(async () => {
    try {
      applyCheckResult(await fetchBanCheck());
    } catch (err) {
      console.error('Failed to check banned status:', err);
    }
  }, [applyCheckResult]);

  useEffect(() => {
    let active = true;
    void fetchBanCheck()
      .then((result) => {
        if (active) applyCheckResult(result);
      })
      .catch((err) => {
        console.error('Failed to check banned status:', err);
      });
    const intervalId = setInterval(() => void check(), 10000);
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);

    return () => {
      active = false;
      clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, [applyCheckResult, check]);

  const logout = useCallback(() => {
    try {
      localStorage.removeItem('auth_token');
      clearBanSession();
      clearAllClientCaches();
    } catch (err) {
      console.warn('Failed to clear auth session on logout:', err);
    }
    router.replace('/login');
  }, [router]);

  const untilText = useMemo(() => {
    if (!until) return null;
    try {
      return new Date(until).toLocaleString(locale);
    } catch (err) {
      console.warn('Failed to format ban expiration date:', err);
      return until;
    }
  }, [until, locale]);

  return {
    reason,
    untilText,
    username,
    logout,
    loading,
  };
}
