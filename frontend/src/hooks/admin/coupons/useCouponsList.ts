import { useState, useCallback, useEffect, useRef } from 'react';
import { useRouter } from '@/i18n/routing';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { fetchBrandingData, getCachedBrandingSync } from '@/utils/configCache';
import type { AdminCouponItem, CouponPagination, CouponsListResponse } from '@/components/admin/coupons/types';

interface CouponPlanOption {
  id: string;
  name: string;
  pricePerMonth?: number;
  currency?: string;
}

export function useCouponsList(initialPage = 1, limit = 10) {
  const router = useRouter();
  const routerRef = useRef(router);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const [coupons, setCoupons] = useState<AdminCouponItem[]>([]);
  const [plans, setPlans] = useState<CouponPlanOption[]>([]);
  const [currency, setCurrency] = useState<string>(() => getCachedBrandingSync().currency || 'USD');
  const [page, setPage] = useState(initialPage);
  const [pagination, setPagination] = useState<CouponPagination>({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sort, setSort] = useState('newest');

  const filterKey = `${debouncedSearch}:${statusFilter}:${typeFilter}:${sort}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setPage(1);
  }

  const flightKeyState = `${page}:${debouncedSearch}:${statusFilter}:${typeFilter}:${sort}`;
  const [prevFlightKey, setPrevFlightKey] = useState(flightKeyState);
  if (prevFlightKey !== flightKeyState) {
    setPrevFlightKey(flightKeyState);
    setLoading(true);
    setError(null);
  }

  type FetchCouponsResult =
    | { kind: 'redirect' }
    | { kind: 'ok'; coupons: AdminCouponItem[]; pagination: CouponPagination; plans: CouponPlanOption[] | null; currency?: string }
    | { kind: 'error'; message: string };

  const inFlightRef = useRef<{ key: string; promise: Promise<FetchCouponsResult> } | null>(null);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const requestCoupons = useCallback(async (
    currentPage: number,
    search: string,
    status: string,
    type: string,
    sortOrder: string
  ): Promise<FetchCouponsResult> => {
    const flightKey = `${currentPage}:${search}:${status}:${type}:${sortOrder}`;
    if (inFlightRef.current?.key === flightKey) {
      return inFlightRef.current.promise;
    }

    const promise = (async (): Promise<FetchCouponsResult> => {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!token) {
        const redirect = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/admin/coupons';
        routerRef.current.replace(`/login?redirect=${encodeURIComponent(redirect)}`);
        return { kind: 'redirect' };
      }

      try {
        const params = new URLSearchParams({
          page: String(currentPage),
          limit: String(limit),
          search: search.trim(),
          status,
          type,
          sort: sortOrder,
        });

        const [couponsRes, plansRes, brandingData] = await Promise.all([
          fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/coupons?${params.toString()}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/plans`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetchBrandingData(),
        ]);

        if (couponsRes.status === 401 || plansRes.status === 401) {
          if (typeof window !== 'undefined') localStorage.removeItem('auth_token');
          const redirect = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/admin/coupons';
          routerRef.current.replace(`/login?redirect=${encodeURIComponent(redirect)}`);
          return { kind: 'redirect' };
        }

        if (couponsRes.status === 403 || plansRes.status === 403) {
          routerRef.current.replace('/dashboard');
          return { kind: 'redirect' };
        }

        if (!couponsRes.ok) {
          const errData = await couponsRes.json().catch(() => ({}));
          throw new Error(errData.error || errData.message || 'ERR_INTERNAL_SERVER_ERROR');
        }

        const cData: CouponsListResponse = await couponsRes.json().catch(() => ({ coupons: [], total: 0, page: 1, limit, totalPages: 1 }));
        let nextPlans: CouponPlanOption[] | null = null;
        if (plansRes.ok) {
          const pData = await plansRes.json().catch(() => ({}));
          const rawPlans = pData.plans || pData || [];
          nextPlans = Array.isArray(rawPlans) ? rawPlans : [];
        }

        return {
          kind: 'ok',
          coupons: cData.coupons || [],
          pagination: {
            page: cData.page || 1,
            totalPages: cData.totalPages || 1,
            total: cData.total || 0,
          },
          plans: nextPlans,
          currency: brandingData?.currency,
        };
      } catch (err: unknown) {
        return {
          kind: 'error',
          message: err instanceof Error ? err.message : 'ERR_UNKNOWN',
        };
      } finally {
        if (inFlightRef.current?.key === flightKey) {
          inFlightRef.current = null;
        }
      }
    })();

    inFlightRef.current = { key: flightKey, promise };
    return promise;
  }, [limit]);

  const applyResult = useCallback((result: FetchCouponsResult) => {
    if (result.kind === 'ok') {
      setCoupons(result.coupons);
      setPagination(result.pagination);
      if (result.plans !== null) setPlans(result.plans);
      if (result.currency) setCurrency(result.currency);
      setError(null);
      setLoading(false);
    } else if (result.kind === 'error') {
      setError(result.message);
      setLoading(false);
    }
  }, []);

  const fetchCoupons = useCallback(async (
    currentPage = page,
    search = debouncedSearch,
    status = statusFilter,
    type = typeFilter,
    sortOrder = sort
  ) => {
    setLoading(true);
    setError(null);
    const result = await requestCoupons(currentPage, search, status, type, sortOrder);
    applyResult(result);
  }, [page, debouncedSearch, statusFilter, typeFilter, sort, requestCoupons, applyResult]);

  useEffect(() => {
    let active = true;
    void requestCoupons(page, debouncedSearch, statusFilter, typeFilter, sort).then((result) => {
      if (active) applyResult(result);
    });
    return () => {
      active = false;
    };
  }, [page, debouncedSearch, statusFilter, typeFilter, sort, requestCoupons, applyResult]);

  return {
    coupons,
    plans,
    currency,
    page,
    setPage,
    handlePageChange: setPage,
    pagination,
    loading,
    error,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    typeFilter,
    setTypeFilter,
    sort,
    setSort,
    refresh: () => fetchCoupons(page, debouncedSearch, statusFilter, typeFilter, sort),
    refetch: () => fetchCoupons(page, debouncedSearch, statusFilter, typeFilter, sort),
  };
}
