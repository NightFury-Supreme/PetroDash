import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { adminUsersApi } from '@/utils/api/adminUsers';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { useAdminUserMutations } from './useAdminUserMutations';
import {
  REFERRAL_PAGE_SIZE,
  userDetailCache,
  inFlightDetailRequests,
  inFlightInvoices,
  inFlightActivity,
  getInFlightPlans,
  setInFlightPlans,
} from './adminUserDetailCache';
import type { AdminSubRow } from '@/components/admin/billing/AdminBillingSubscriptionRow';
import type {
  AdminUserDetailData,
  UserFormData,
  UserResources,
  UserPlanItem,
  UserReferralData,
  UserBanData,
  InvoiceItem,
  ActivityLogItem,
} from './types';

export function useAdminUserDetail(id: string) {
  const resolvedId = Array.isArray(id) ? (id[0] || '') : (typeof id === 'string' ? id.trim() : '');
  const cachedData = userDetailCache.get(resolvedId);

  const [loading, setLoading] = useState(!cachedData);
  const [data, setData] = useState<AdminUserDetailData | null>(cachedData || null);
  const [saving, setSaving] = useState(false);

  const [userForm, setUserForm] = useState<UserFormData>(cachedData?.user || {});
  const [resources, setResources] = useState<UserResources>(cachedData?.user?.resources || {});
  const [plans, setPlans] = useState<UserPlanItem[]>(cachedData?.plans || []);
  const [subscriptions, setSubscriptions] = useState<AdminSubRow[]>(cachedData?.subscriptions || []);
  const [referral, setReferral] = useState<UserReferralData | null>(cachedData?.referral || null);
  const [ban, setBan] = useState<UserBanData | null>(cachedData?.user?.ban || cachedData?.ban || null);
  const [allPlans, setAllPlans] = useState<Record<string, unknown>[]>([]);
  const [plansLoading, setPlansLoading] = useState(false);

  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [invoicePage, setInvoicePage] = useState(1);
  const [invoiceTotalPages, setInvoiceTotalPages] = useState(1);
  const [invoiceTotal, setInvoiceTotal] = useState(0);
  const [invoicesLoading, setInvoicesLoading] = useState(false);

  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityPage, setActivityPage] = useState(1);
  const [activityTotalPages, setActivityTotalPages] = useState(1);
  const [activityTotalLogs, setActivityTotalLogs] = useState(0);

  const [referralPage, setReferralPage] = useState(1);

  const loadedIdRef = useRef<string | null>(cachedData ? resolvedId : null);
  const activeIdRef = useRef<string>(resolvedId);
  const plansLoadedRef = useRef(false);
  const invoicesLoadedRef = useRef<string | null>(null);
  const activityLoadedRef = useRef<string | null>(null);

  useEffect(() => {
    activeIdRef.current = resolvedId;
  }, [resolvedId]);

  const getAuthToken = (): string => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('auth_token') || '';
  };

  const applyDetailSnapshot = useCallback((snapshot: AdminUserDetailData | null, targetId: string | null) => {
    setData(snapshot);
    setUserForm(snapshot?.user || {});
    setResources(snapshot?.user?.resources || {});
    setPlans(snapshot?.plans || []);
    setSubscriptions(snapshot?.subscriptions || []);
    setReferral(snapshot?.referral || null);
    setBan(snapshot?.user?.ban || snapshot?.ban || null);
    loadedIdRef.current = snapshot ? targetId : null;
  }, []);

  const loadUser = useCallback(async (refPage = 1, forceInitial = false) => {
    const token = getAuthToken();
    if (!token || !resolvedId) return;

    const cacheKey = `${resolvedId}:${refPage}`;
    if (inFlightDetailRequests.has(cacheKey)) {
      await inFlightDetailRequests.get(cacheKey);
      return;
    }

    if (loadedIdRef.current !== resolvedId || forceInitial) {
      setLoading(true);
    }

    const fetchPromise = (async () => {
      try {
        const url = createApiUrl(`/api/admin/users/${encodeURIComponent(resolvedId)}`);
        url.searchParams.set('referralPage', refPage.toString());
        url.searchParams.set('referralPageSize', REFERRAL_PAGE_SIZE.toString());
        const r = await fetchWithRetry(url.toString(), { headers: { Authorization: `Bearer ${token}` } });
        const d = await r.json();
        if (activeIdRef.current !== resolvedId) return;
        if (!r.ok) {
          applyDetailSnapshot(null, null);
          return;
        }

        const refData: UserReferralData = d.referral || {
          code: d.user?.referralCode || '',
          coinsEarned: d.user?.referralStats?.coinsEarned || 0,
          referredCount: d.user?.referralStats?.referredCount || 0,
          referredUsers: [],
          meta: { total: 0, page: 1, pageSize: REFERRAL_PAGE_SIZE, totalPages: 1 },
        };
        if (!refData.code && d.user?.referralCode) {
          refData.code = d.user.referralCode;
        }

        const resolvedBan = d.user?.ban || d.ban || { isBanned: false, reason: '', until: null };
        const fullDetailData: AdminUserDetailData = { ...d, referral: refData, ban: resolvedBan };
        userDetailCache.set(resolvedId, fullDetailData);
        applyDetailSnapshot(fullDetailData, resolvedId);
      } catch (err) {
        if (activeIdRef.current === resolvedId) {
          applyDetailSnapshot(null, null);
        }
        console.error('Failed to load admin user detail:', err);
      } finally {
        inFlightDetailRequests.delete(cacheKey);
        if (activeIdRef.current === resolvedId) {
          setLoading(false);
        }
      }
    })();

    inFlightDetailRequests.set(cacheKey, fetchPromise);
    await fetchPromise;
  }, [resolvedId, applyDetailSnapshot]);

  const loadPlans = useCallback(async (force = false) => {
    if (plansLoadedRef.current && !force) return;
    const token = getAuthToken();
    if (!token) return;
    const currentInFlight = getInFlightPlans();
    if (currentInFlight) {
      await currentInFlight;
      return;
    }
    const reqPromise = (async () => {
      try {
        setPlansLoading(true);
        const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/plans?limit=1000`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const d = await r.json();
        if (r.ok) {
          setAllPlans(d.plans || d || []);
          plansLoadedRef.current = true;
        }
      } catch (err) {
        console.error('Failed to load admin plans:', err);
      } finally {
        setInFlightPlans(null);
        setPlansLoading(false);
      }
    })();
    setInFlightPlans(reqPromise);
    await reqPromise;
  }, []);

  const loadInvoices = useCallback(async (page: number, force = false) => {
    const token = getAuthToken();
    if (!token || !resolvedId) return;
    const key = `${resolvedId}:${page}`;
    if (!force && invoicesLoadedRef.current === key) return;
    if (inFlightInvoices.has(key)) {
      await inFlightInvoices.get(key);
      return;
    }

    const fetchPromise = (async () => {
      try {
        setInvoicesLoading(true);
        const url = createApiUrl('/api/admin/payments/ledger');
        url.searchParams.set('userId', resolvedId);
        url.searchParams.set('page', page.toString());
        url.searchParams.set('limit', '10');
        const r = await fetchWithRetry(url.toString(), { headers: { Authorization: `Bearer ${token}` } });
        const d = await r.json();
        if (r.ok && activeIdRef.current === resolvedId) {
          setInvoices(d.payments || []);
          setInvoiceTotalPages(d.totalPages || 1);
          setInvoiceTotal(d.total || 0);
          setInvoicePage(page);
          invoicesLoadedRef.current = key;
        }
      } catch (err) {
        console.error('Failed to load user invoices:', err);
      } finally {
        inFlightInvoices.delete(key);
        setInvoicesLoading(false);
      }
    })();

    inFlightInvoices.set(key, fetchPromise);
    await fetchPromise;
  }, [resolvedId]);

  const loadActivity = useCallback(async (page: number = 1, force = false) => {
    const token = getAuthToken();
    if (!token || !resolvedId) return;
    const key = `${resolvedId}:${page}`;
    if (!force && activityLoadedRef.current === key) return;
    if (inFlightActivity.has(key)) {
      await inFlightActivity.get(key);
      return;
    }

    const fetchPromise = (async () => {
      try {
        setActivityLoading(true);
        const { res, data: resData } = await adminUsersApi.getUserActivity(resolvedId, page, 10, token);
        if (res.ok && resData?.success && activeIdRef.current === resolvedId) {
          setActivityLogs(resData.data || []);
          setActivityTotalLogs(resData.pagination?.total || 0);
          setActivityTotalPages(resData.pagination?.pages || 1);
          setActivityPage(page);
          activityLoadedRef.current = key;
        }
      } catch (err) {
        console.error('Failed to load user activity:', err);
      } finally {
        inFlightActivity.delete(key);
        setActivityLoading(false);
      }
    })();

    inFlightActivity.set(key, fetchPromise);
    await fetchPromise;
  }, [resolvedId]);

  useEffect(() => {
    if (!resolvedId || loadedIdRef.current === resolvedId) return;
    const nextCached = userDetailCache.get(resolvedId) || null;
    applyDetailSnapshot(nextCached, nextCached ? resolvedId : null);
    setInvoices([]);
    setInvoicePage(1);
    setInvoiceTotalPages(1);
    setInvoiceTotal(0);
    invoicesLoadedRef.current = null;
    setActivityLogs([]);
    setActivityPage(1);
    setActivityTotalPages(1);
    setActivityTotalLogs(0);
    activityLoadedRef.current = null;
    setReferralPage(1);
    setLoading(!nextCached);
    loadUser(1, !nextCached);
  }, [resolvedId, applyDetailSnapshot, loadUser]);

  const mutations = useAdminUserMutations({
    id: resolvedId,
    getAuthToken,
    loadUser,
    loadActivity,
    referralPage,
    activityPage,
    setUserForm,
    setResources,
    setBan,
    setReferral,
    setSaving,
  });

  return {
    loading, data, saving,
    userForm, setUserForm,
    resources, setResources,
    plans, subscriptions, referral, ban,
    allPlans, plansLoading,
    invoices, invoicePage, setInvoicePage, invoiceTotalPages, invoiceTotal, invoicesLoading,
    activityLogs, activityLoading, activityPage, setActivityPage, activityTotalPages, activityTotalLogs,
    loadActivity,
    referralPage, setReferralPage, REFERRAL_PAGE_SIZE,
    loadUser, loadInvoices, loadPlans,
    ...mutations,
  };
}

export * from './types';
export * from './useAdminUserMutations';
