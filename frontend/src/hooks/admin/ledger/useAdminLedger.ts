import { useState, useCallback, useRef, useEffect } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { downloadInvoicePdf } from '@/utils/invoiceDownload';

export interface LedgerItem {
  id: string;
  publicId?: string;
  itemType?: 'plan' | 'credit_topup';
  meta?: {
    creditsToCredit?: number;
  };
  status: string;
  provider: string;
  amount: number;
  currency: string;
  baseAmount?: number | null;
  baseCurrency?: string | null;
  exchangeRate?: number | null;
  rateTimestamp?: string | null;
  settlementAmount?: number | null;
  settlementCurrency?: string | null;
  createdAt: string;
  updatedAt?: string;
  userId?: {
    id?: string;
    publicId?: string;
    username?: string;
    email?: string;
    avatarUrl?: string;
    profilePicture?: string;
    oauthProviders?: {
      discord?: { id?: string; avatar?: string };
      google?: { picture?: string };
    };
  } | null;
  planId?: {
    publicId?: string;
    name?: string;
  } | string | null;
  paymentId?: string;
  orderId?: string;
}

export interface LedgerQueryParams {
  status?: string;
  provider?: string;
  search?: string;
  sort?: string;
  page?: number;
  limit?: number;
}

export function useAdminLedger(initialParams: LedgerQueryParams = {}) {
  const [items, setItems] = useState<LedgerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [refunding, setRefunding] = useState<string | null>(null);
  const [voiding, setVoiding] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const initialParamsRef = useRef<LedgerQueryParams>(initialParams);

  useEffect(() => {
    initialParamsRef.current = initialParams;
  }, [initialParams]);

  const load = useCallback(async (params?: LedgerQueryParams) => {
    const activeParams = params ?? initialParamsRef.current;
    setError(null);
    setLoading(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!token) {
        throw new Error('ERR_UNAUTHORIZED');
      }

      const q = new URLSearchParams();
      if (activeParams.status) q.set('status', activeParams.status);
      if (activeParams.provider) q.set('provider', activeParams.provider);
      if (activeParams.search) q.set('search', activeParams.search);
      if (activeParams.sort) q.set('sort', activeParams.sort);
      q.set('page', (activeParams.page || 1).toString());
      q.set('limit', (activeParams.limit || 10).toString());

      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/payments/ledger?${q.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorCode(d, 'ERR_PAYMENTS_LOAD_FAILED'));
      }

      const data = await res.json();
      if (Array.isArray(data)) {
        setItems(data);
        setPagination({ page: 1, totalPages: 1, total: data.length });
      } else {
        setItems(data.payments || []);
        setPagination({
          page: data.page || 1,
          totalPages: data.totalPages || 1,
          total: data.total || 0,
        });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'ERR_PAYMENTS_LOAD_FAILED');
    } finally {
      setLoading(false);
    }
  }, []);

  const refundPayment = useCallback(async (id: string): Promise<boolean> => {
    setRefunding(id);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/payments/${encodeURIComponent(id)}/refund`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorCode(d, 'ERR_REFUND_FAILED'));
      }
      return true;
    } finally {
      setRefunding(null);
    }
  }, []);

  const voidPayment = useCallback(async (id: string): Promise<boolean> => {
    setVoiding(id);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/payments/${encodeURIComponent(id)}/void`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorCode(d, 'ERR_VOID_FAILED'));
      }
      return true;
    } finally {
      setVoiding(null);
    }
  }, []);

  const downloadInvoice = useCallback(async (paymentId: string): Promise<void> => {
    setDownloading(paymentId);
    try {
      await downloadInvoicePdf(paymentId, true);
    } finally {
      setDownloading(null);
    }
  }, []);

  return {
    items,
    loading,
    error,
    pagination,
    refunding,
    voiding,
    downloading,
    load,
    refundPayment,
    voidPayment,
    downloadInvoice,
  };
}
