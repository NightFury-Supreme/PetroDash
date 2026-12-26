'use client';

import { useState, useEffect, useCallback } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import type { BillingSummary, CoinTransactionItem } from '@/utils/billing';

export function useBillingSummary(enabled = true) {
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [transactions, setTransactions] = useState<CoinTransactionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<string | null>(null);

  const [prevEnabled, setPrevEnabled] = useState(enabled);
  if (prevEnabled !== enabled) {
    setPrevEnabled(enabled);
    setLoading(enabled);
  }

  const requestSummary = useCallback(async (): Promise<
    | { kind: 'disabled' }
    | { kind: 'no-token' }
    | { kind: 'ok'; summary: BillingSummary | null; transactions: CoinTransactionItem[] | null; error: string | null }
    | { kind: 'error'; error: string }
  > => {
    if (!enabled) return { kind: 'disabled' };
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return { kind: 'no-token' };
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [sumRes, txRes] = await Promise.all([
        fetchWithRetry(createApiUrl('/api/billing/summary').toString(), { headers }),
        fetchWithRetry(createApiUrl('/api/billing/transactions?page=1&pageSize=8').toString(), { headers }),
      ]);
      const nextSummary = sumRes.ok ? await sumRes.json() : null;
      const resolvedTx = txRes.ok ? await txRes.json() : null;
      return {
        kind: 'ok',
        summary: nextSummary,
        transactions: resolvedTx ? (Array.isArray(resolvedTx?.data) ? resolvedTx.data : []) : null,
        error: sumRes.ok ? null : 'ERR_BILLING_SUMMARY_FAILED',
      };
    } catch (err) {
      console.error('Failed to load billing summary:', err);
      return { kind: 'error', error: 'ERR_BILLING_SUMMARY_FAILED' };
    }
  }, [enabled]);

  const applySummaryResult = useCallback((result:
    | { kind: 'disabled' }
    | { kind: 'no-token' }
    | { kind: 'ok'; summary: BillingSummary | null; transactions: CoinTransactionItem[] | null; error: string | null }
    | { kind: 'error'; error: string }
  ) => {
    if (result.kind === 'no-token') {
      setSummary(null);
      setTransactions([]);
      setError(null);
    } else if (result.kind === 'ok') {
      if (result.summary !== null) setSummary(result.summary);
      if (result.transactions !== null) setTransactions(result.transactions);
      setError(result.error);
    } else if (result.kind === 'error') {
      setError(result.error);
    }
    setLoading(false);
  }, []);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const result = await requestSummary();
    applySummaryResult(result);
  }, [enabled, requestSummary, applySummaryResult]);

  useEffect(() => {
    let active = true;
    void requestSummary().then((result) => {
      if (active) applySummaryResult(result);
    });
    const onUpdate = () => void refresh();
    const onLogout = () => {
      setSummary(null);
      setTransactions([]);
      setError(null);
      setLoading(false);
    };
    window.addEventListener('servers:update', onUpdate);
    window.addEventListener('resources:update', onUpdate);
    window.addEventListener('billing:update', onUpdate);
    window.addEventListener('auth:logout', onLogout);
    return () => {
      active = false;
      window.removeEventListener('servers:update', onUpdate);
      window.removeEventListener('resources:update', onUpdate);
      window.removeEventListener('billing:update', onUpdate);
      window.removeEventListener('auth:logout', onLogout);
    };
  }, [requestSummary, applySummaryResult, refresh]);

  return { summary, transactions, loading, error, refresh };
}
