import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { adminUsersApi } from '@/utils/api/adminUsers';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useTabQueryParam } from '@/hooks/useTabQueryParam';
import type { AdminUserListItem } from './types';
import {
  type UserTab,
  type AdminUserPagination,
  type TabDataState,
  memoryTabCache,
  inFlightRequests,
  applyBanToTabCache,
  applyDeleteToTabCache,
} from './adminUsersCache';

export type { UserTab, AdminUserPagination };

const USER_TABS: readonly UserTab[] = ['all', 'active', 'banned', 'staff', 'admins'];

export function useAdminUsers(
  initialTab: UserTab = 'all',
  initialSearch = '',
  initialPage = 1,
  initialPageSize = 10
) {
  const [activeTab, setUrlTab] = useTabQueryParam<UserTab>(USER_TABS, initialTab);
  const [search, setSearch] = useState(initialSearch);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [sortBy, setSortBy] = useState('newest');

  const [tabCache, setTabCache] = useState<Record<UserTab, TabDataState>>(memoryTabCache);
  const tabCacheRef = useRef(tabCache);

  useEffect(() => {
    tabCacheRef.current = tabCache;
  }, [tabCache]);

  const [tabLoading, setTabLoading] = useState<Record<UserTab, boolean>>({
    all: false,
    active: false,
    banned: false,
    staff: false,
    admins: false,
  });

  const [error, setError] = useState<string | null>(null);
  const [banningUserId, setBanningUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);

  const getAuthToken = (): string => (typeof window !== 'undefined' ? localStorage.getItem('auth_token') || '' : '');

  const fetchTabData = useCallback(
    async (
      targetTab: UserTab,
      targetPage: number,
      querySearch: string,
      querySort: string
    ) => {
      const token = getAuthToken();
      if (!token) return;

      const cacheKey = `${targetTab}:${targetPage}:${querySearch.trim()}:${querySort}:${pageSize}`;
      if (inFlightRequests.has(cacheKey)) {
        await inFlightRequests.get(cacheKey);
        return;
      }

      setTabLoading((prev) => ({ ...prev, [targetTab]: true }));

      const fetchPromise = (async () => {
        try {
          const url = createApiUrl('/api/admin/users');
          if (querySearch.trim()) url.searchParams.set('search', querySearch.trim());
          if (targetTab === 'active') url.searchParams.set('status', 'active');
          if (targetTab === 'banned') url.searchParams.set('status', 'banned');
          if (targetTab === 'staff') url.searchParams.set('role', 'staff');
          if (targetTab === 'admins') url.searchParams.set('role', 'admin');
          if (querySort) url.searchParams.set('sortBy', querySort);
          url.searchParams.set('paginate', 'true');
          url.searchParams.set('page', targetPage.toString());
          url.searchParams.set('pageSize', pageSize.toString());

          const res = await fetchWithRetry(url.toString(), {
            headers: { Authorization: `Bearer ${token}` },
          });

          const d = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(extractApiErrorCode(d, 'ERR_FETCH_FAILED'));
          }

          const fetchedUsers: AdminUserListItem[] = d.data || d.users || [];
          const fetchedPagination: AdminUserPagination = {
            page: d.meta?.currentPage || d.page || targetPage,
            totalPages: d.meta?.totalPages || d.totalPages || 1,
            total: d.meta?.total || d.total || 0,
          };

          const newTabState: TabDataState = {
            users: fetchedUsers,
            pagination: fetchedPagination,
            loaded: true,
          };

          memoryTabCache[targetTab] = newTabState;
          setTabCache((prev) => ({ ...prev, [targetTab]: newTabState }));
          setError(null);
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : 'ERR_FETCH_FAILED';
          setError(msg);
        } finally {
          inFlightRequests.delete(cacheKey);
          setTabLoading((prev) => ({ ...prev, [targetTab]: false }));
        }
      })();

      inFlightRequests.set(cacheKey, fetchPromise);
      await fetchPromise;
    },
    [pageSize]
  );

  const switchTab = useCallback(
    (newTab: UserTab) => {
      if (newTab === activeTab) return;
      setUrlTab(newTab);
      setCurrentPage(1);
      setSearch('');

      if (!tabCacheRef.current[newTab].loaded) {
        fetchTabData(newTab, 1, '', sortBy);
      }
    },
    [activeTab, setUrlTab, sortBy, fetchTabData]
  );

  const hasMountedRef = useRef(false);
  const prevTabRef = useRef(activeTab);
  const prevSearchRef = useRef(search);
  const prevSortRef = useRef(sortBy);
  const prevPageRef = useRef(currentPage);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      prevTabRef.current = activeTab;
      fetchTabData(activeTab, currentPage, search, sortBy);
      return;
    }
    const tabChanged = prevTabRef.current !== activeTab;
    const searchChanged = prevSearchRef.current !== search;
    const sortChanged = prevSortRef.current !== sortBy;
    const pageChanged = prevPageRef.current !== currentPage;

    prevTabRef.current = activeTab;
    prevSearchRef.current = search;
    prevSortRef.current = sortBy;
    prevPageRef.current = currentPage;

    if (tabChanged || searchChanged || sortChanged || pageChanged) {
      fetchTabData(activeTab, currentPage, search, sortBy);
    }
  }, [activeTab, currentPage, search, sortBy, fetchTabData]);

  const toggleBanUser = async (
    user: AdminUserListItem,
    options?: { reason?: string; durationMinutes?: number }
  ) => {
    const token = getAuthToken();
    if (!token) return;

    const isCurrentlyBanned = Boolean(user.ban?.isBanned);
    setBanningUserId(user.id);

    try {
      const payload = isCurrentlyBanned
        ? { isBanned: false }
        : {
            isBanned: true,
            reason: options?.reason || '',
            durationMinutes: options?.durationMinutes,
          };

      const res = await adminUsersApi.banUser(user.id, payload, token);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorCode(d, 'ERR_BAN_USER_FAILED'));
      }

      setTabCache((prev) => applyBanToTabCache(prev, user, isCurrentlyBanned, options));
    } finally {
      setBanningUserId(null);
    }
  };

  const deleteUser = async (userId: string) => {
    const token = getAuthToken();
    if (!token) return;

    setDeletingUserId(userId);
    try {
      const { res, data } = await adminUsersApi.deleteUser(userId, token);
      if (!res.ok) {
        throw new Error(extractApiErrorCode(data, 'ERR_DELETE_USER_FAILED'));
      }

      setTabCache((prev) => applyDeleteToTabCache(prev, userId));
      fetchTabData(activeTab, currentPage, search, sortBy);
    } finally {
      setDeletingUserId(null);
    }
  };

  const currentTabData = tabCache[activeTab];
  const users = currentTabData.users;
  const pagination = currentTabData.pagination;
  const loading = tabLoading[activeTab];
  const isInitialLoading = !tabCache.all.loaded && tabLoading.all && tabCache.all.users.length === 0;

  return {
    activeTab,
    setActiveTab: switchTab,
    users,
    pagination,
    error,
    loading,
    isInitialLoading,
    search,
    setSearch,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    sortBy,
    setSortBy,
    banningUserId,
    deletingUserId,
    refreshUsers: () => fetchTabData(activeTab, currentPage, search, sortBy),
    toggleBanUser,
    deleteUser,
  };
}
