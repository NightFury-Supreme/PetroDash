'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { adminUsersApi } from '@/utils/api/adminUsers';
import { useToast } from '@/components/ui/ToastProvider';
import type { LogEntry } from '@/components/ui/SharedLogsTable';

export type AdminUserActivityLogItem = LogEntry;

export function useAdminUserActivity(userId: string, limit: number = 10) {
  const resolvedUserId = Array.isArray(userId) ? (userId[0] || '') : (typeof userId === 'string' ? userId.trim() : '');
  const tErrorBackend = useTranslations('BackendErrors');
  const tCommon = useTranslations('Common');
  const { showError } = useToast();
  const showErrorRef = useRef(showError);

  useEffect(() => {
    showErrorRef.current = showError;
  }, [showError]);

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(resolvedUserId));
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalLogs, setTotalLogs] = useState(0);

  const [prevUserId, setPrevUserId] = useState(resolvedUserId);
  if (prevUserId !== resolvedUserId) {
    setPrevUserId(resolvedUserId);
    setPage(1);
    setLoading(Boolean(resolvedUserId));
  }

  const loadedKeyRef = useRef<string | null>(null);

  const requestLogs = useCallback(
    async (p: number): Promise<
      | { kind: 'no-op' }
      | { kind: 'ok'; logs: LogEntry[]; total: number; pages: number }
      | { kind: 'error'; message: string }
    > => {
      if (!resolvedUserId) return { kind: 'no-op' };
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!token) return { kind: 'no-op' };

      try {
        const { res, data } = await adminUsersApi.getUserActivity(resolvedUserId, p, limit, token);
        if (!res.ok) {
          const errCode = data?.code || data?.error || 'ERR_ACTIVITY_FETCH_FAILED';
          const msg = tErrorBackend.has(errCode)
            ? tErrorBackend(errCode)
            : data?.message || tCommon('somethingWentWrong');
          throw new Error(msg);
        }
        if (data?.success) {
          return {
            kind: 'ok',
            logs: data.data || [],
            total: data.pagination?.total || 0,
            pages: data.pagination?.pages || 1,
          };
        }
        return { kind: 'no-op' };
      } catch (e: unknown) {
        return { kind: 'error', message: e instanceof Error ? e.message : tCommon('error') };
      }
    },
    [resolvedUserId, limit, tErrorBackend, tCommon]
  );

  const applyResult = useCallback((result:
    | { kind: 'no-op' }
    | { kind: 'ok'; logs: LogEntry[]; total: number; pages: number }
    | { kind: 'error'; message: string }
  ) => {
    if (result.kind === 'ok') {
      setLogs(result.logs);
      setTotalLogs(result.total);
      setTotalPages(result.pages);
    } else if (result.kind === 'error') {
      showErrorRef.current(
        tErrorBackend.has(result.message) ? tErrorBackend(result.message) : result.message || tCommon('error')
      );
    }
    setLoading(false);
  }, [tErrorBackend, tCommon]);

  const fetchLogs = useCallback(
    async (p: number) => {
      if (!resolvedUserId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      const result = await requestLogs(p);
      applyResult(result);
    },
    [resolvedUserId, requestLogs, applyResult]
  );

  useEffect(() => {
    if (!resolvedUserId) return;
    const key = `${resolvedUserId}:${page}:${limit}`;
    if (loadedKeyRef.current === key) return;
    let active = true;
    void requestLogs(page).then((result) => {
      if (!active) return;
      if (result.kind === 'ok') {
        loadedKeyRef.current = key;
      }
      applyResult(result);
    });
    return () => {
      active = false;
    };
  }, [resolvedUserId, page, limit, requestLogs, applyResult]);

  const refresh = useCallback(() => {
    fetchLogs(page);
  }, [page, fetchLogs]);

  return {
    logs,
    loading,
    page,
    setPage,
    totalPages,
    totalLogs,
    refresh,
  };
}

export default useAdminUserActivity;
