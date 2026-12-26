import { useState, useCallback, useRef, useEffect } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations, useMessages } from 'next-intl';
import { findMatchingActionKeys } from '@/components/ui/logs';
import { AuditLog, LogsResponse, LogFilters } from './types';

const INITIAL_FILTERS: LogFilters = {
  q: '',
  action: '',
  actorId: '',
  resourceType: '',
  requestId: '',
  severity: '',
};

export function useAdminLogs() {
  const tError = useTranslations('GlobalErrors');
  const tErrorBackend = useTranslations('BackendErrors');
  const tCommon = useTranslations('Common');
  const messages = useMessages() as Record<string, unknown> | undefined;
  const { showError } = useToast();

  const messagesRef = useRef(messages);
  const tErrorRef = useRef(tError);
  const tErrorBackendRef = useRef(tErrorBackend);
  const tCommonRef = useRef(tCommon);
  const showErrorRef = useRef(showError);

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const logsRef = useRef(logs);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize] = useState(50);
  const [sortBy, setSortBy] = useState('date_desc');
  const [filters, setFilters] = useState<LogFilters>(INITIAL_FILTERS);
  const filtersRef = useRef(filters);
  const sortByRef = useRef(sortBy);

  useEffect(() => {
    messagesRef.current = messages;
    tErrorRef.current = tError;
    tErrorBackendRef.current = tErrorBackend;
    tCommonRef.current = tCommon;
    showErrorRef.current = showError;
    logsRef.current = logs;
    filtersRef.current = filters;
    sortByRef.current = sortBy;
  }, [messages, tError, tErrorBackend, tCommon, showError, logs, filters, sortBy]);

  const inFlightRef = useRef<string | null>(null);
  const requestSeqRef = useRef(0);
  const loadedKeyRef = useRef<string | null>(null);

  const loadLogs = useCallback(
    async (pageNum = 1, filterParams = filtersRef.current, sortParam = sortByRef.current) => {
      const key = `${pageNum}:${sortParam}:${JSON.stringify(filterParams)}`;
      if (inFlightRef.current === key) return;
      inFlightRef.current = key;
      const seq = ++requestSeqRef.current;

      setError(null);
      setLoading(true);
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        if (!token) {
          setError(tErrorRef.current('authenticationRequired'));
          inFlightRef.current = null;
          setLoading(false);
          return;
        }

        const params = new URLSearchParams();
        params.set('page', pageNum.toString());
        params.set('pageSize', pageSize.toString());
        params.set('sortBy', sortParam);

        if (filterParams.q) {
          params.set('q', filterParams.q);
          const matchedActions = findMatchingActionKeys(
            filterParams.q,
            messagesRef.current?.ActivityLog
          );
          if (matchedActions.length > 0) {
            params.set('matchedActions', matchedActions.join(','));
          }
        }
        if (filterParams.action) params.set('action', filterParams.action);
        if (filterParams.actorId) params.set('actorId', filterParams.actorId);
        if (filterParams.resourceType) params.set('resourceType', filterParams.resourceType);
        if (filterParams.requestId) params.set('requestId', filterParams.requestId);
        if (filterParams.severity) params.set('severity', filterParams.severity);

        const apiBase = process.env.NEXT_PUBLIC_API_BASE || '';
        const response = await fetchWithRetry(`${apiBase}/api/admin/logs?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          const errCode = errorData?.code || errorData?.error || 'ERR_FAILED_TO_LOAD_LOGS';
          const msg = tErrorBackendRef.current.has(errCode)
            ? tErrorBackendRef.current(errCode)
            : errorData?.message || errorData?.error || tCommonRef.current('somethingWentWrong');
          throw new Error(msg);
        }

        const data: LogsResponse = await response.json();
        if (requestSeqRef.current !== seq) return;
        setLogs(data.list || []);
        setTotal(data.total || 0);
        setPage(data.page || 1);
        loadedKeyRef.current = key;
      } catch (err: unknown) {
        if (requestSeqRef.current !== seq) return;
        const msg = err instanceof Error ? err.message : tErrorRef.current('unknownError');
        setError(msg);
        if (logsRef.current.length > 0) {
          showErrorRef.current(msg);
        }
      } finally {
        if (inFlightRef.current === key) {
          inFlightRef.current = null;
        }
        if (requestSeqRef.current === seq) {
          setLoading(false);
        }
      }
    },
    [pageSize]
  );

  const handlePageChange = useCallback((newPage: number) => {
    loadLogs(newPage, filtersRef.current, sortByRef.current);
  }, [loadLogs]);

  const handleFilterChange = useCallback((key: keyof LogFilters, value: string) => {
    const newFilters = { ...filtersRef.current, [key]: value };
    setFilters(newFilters);
    loadLogs(1, newFilters, sortByRef.current);
  }, [loadLogs]);

  const handleSearchChange = useCallback((value: string) => {
    const newFilters = { ...filtersRef.current, q: value };
    setFilters(newFilters);
    loadLogs(1, newFilters, sortByRef.current);
  }, [loadLogs]);

  const handleClearFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
    loadLogs(1, INITIAL_FILTERS, sortByRef.current);
  }, [loadLogs]);

  const handleSortChange = useCallback((newSort: string) => {
    setSortBy(newSort);
    loadLogs(1, filtersRef.current, newSort);
  }, [loadLogs]);

  return {
    logs,
    loading,
    error,
    page,
    total,
    pageSize,
    filters,
    sortBy,
    loadLogs,
    handlePageChange,
    handleFilterChange,
    handleSearchChange,
    handleClearFilters,
    handleSortChange,
  };
}
