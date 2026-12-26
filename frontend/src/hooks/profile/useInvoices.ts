'use client';

import { useState, useEffect } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { downloadInvoicePdf } from '@/utils/invoiceDownload';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';

export interface PaymentItem {
  id: string;
  provider: string;
  providerOrderId?: string;
  providerCaptureId?: string;
  itemType?: 'plan' | 'credit_topup';
  creditsToCredit?: number | null;
  planId: string | null;
  plan?: {
    name: string;
    interval?: string;
  } | null;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
}

export function useInvoices(pageSize: number = 10) {
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalPayments, setTotalPayments] = useState(0);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const { showError } = useToast();

  const tErrorBackend = useTranslations('BackendErrors');
  const tCommon = useTranslations('Common');

  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const handleRefresh = () => setRefreshKey((k) => k + 1);
    window.addEventListener('payments:refresh', handleRefresh);
    window.addEventListener('user:refresh', handleRefresh);
    return () => {
      window.removeEventListener('payments:refresh', handleRefresh);
      window.removeEventListener('user:refresh', handleRefresh);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const fetchPayments = async () => {
      setLoading(true);
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        const base = process.env.NEXT_PUBLIC_API_BASE || '';
        const res = await fetchWithRetry(
          `${base}/api/payments?paginate=true&page=${page}&pageSize=${pageSize}`,
          { headers: { Authorization: `Bearer ${token || ''}` } }
        );
        const data = await res.json().catch(() => ({}));
        if (active && res.ok) {
          setPayments(data.data || []);
          setTotalPayments(data.meta?.total || 0);
          setTotalPages(Math.ceil((data.meta?.total || 0) / (data.meta?.pageSize || pageSize)) || 1);
        } else if (active && !res.ok) {
          setPayments([]);
          setTotalPayments(0);
        }
      } catch (err) {
        console.error('Failed to fetch invoices:', err);
        if (active) {
          setPayments([]);
          setTotalPayments(0);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchPayments();
    return () => {
      active = false;
    };
  }, [page, pageSize, refreshKey]);

  const downloadInvoice = async (id: string) => {
    try {
      setDownloadingId(id);
      await downloadInvoicePdf(id, false);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
    } finally {
      setDownloadingId(null);
    }
  };

  return {
    payments,
    page,
    setPage,
    totalPages,
    totalPayments,
    loading,
    downloadingId,
    downloadInvoice,
  };
}
