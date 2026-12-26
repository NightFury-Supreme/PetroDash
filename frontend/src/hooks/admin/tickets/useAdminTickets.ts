"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { extractApiErrorCode } from "@/utils/api/parseApiError";
import { registerClientCache } from "@/utils/clientCaches";
import { API_BASE, getToken } from "@/components/tickets/utils";
import type { AdminTicketItemData, TicketCounts } from "./types";

interface TicketListResponse {
  tickets?: AdminTicketItemData[];
  total?: number;
  page?: number;
  pages?: number;
  error?: string;
}

interface TicketCountsResponse {
  byStatus?: {
    open?: number;
    pending?: number;
    resolved?: number;
    closed?: number;
  };
  deleted?: number;
}

interface CategoriesResponse {
  categories?: string[];
}

const memoryTicketsListCache = new Map<string, { tickets: AdminTicketItemData[]; total: number }>();
let memoryAdminCountsCache: TicketCounts | null = null;
let memoryAdminCategoriesCache: string[] | null = null;

export function clearAdminCategoriesCache(): void {
  memoryAdminCategoriesCache = null;
}

export function clearAdminTicketsCache(): void {
  memoryTicketsListCache.clear();
  memoryAdminCountsCache = null;
  memoryAdminCategoriesCache = null;
}

registerClientCache(clearAdminTicketsCache);

export function useAdminTickets(
  activeTab: string,
  catFilter: string,
  sortBy: string,
  debouncedQ: string,
  page: number,
  pageSize: number
) {
  const cacheKey = `${activeTab}:${catFilter}:${sortBy}:${debouncedQ}:${page}:${pageSize}`;
  const initialData = memoryTicketsListCache.get(cacheKey);

  const [tickets, setTickets] = useState<AdminTicketItemData[]>(() => initialData?.tickets || []);
  const [total, setTotal] = useState<number>(() => initialData?.total || 0);
  const [loading, setLoading] = useState<boolean>(() => !initialData);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>(() => memoryAdminCategoriesCache || []);
  const [counts, setCounts] = useState<TicketCounts>(
    () => memoryAdminCountsCache || { all: 0, open: 0, pending: 0, resolved: 0, closed: 0, deleted: 0 }
  );
  const [countsLoading, setCountsLoading] = useState<boolean>(() => !memoryAdminCountsCache);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const requestCategories = useCallback(async (force = false): Promise<string[] | null> => {
    if (!force && memoryAdminCategoriesCache) return memoryAdminCategoriesCache;
    try {
      const token = getToken();
      if (!token) return null;
      const r = await fetchWithRetry(`${API_BASE}/api/admin/tickets/settings/categories`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = (await r.json().catch(() => ({}))) as CategoriesResponse;
      if (r.ok && Array.isArray(d?.categories)) {
        memoryAdminCategoriesCache = d.categories;
        return d.categories;
      }
      return null;
    } catch (err) {
      console.error("Failed to load admin ticket categories:", err);
      return null;
    }
  }, []);

  const loadCategories = useCallback(async (force = false) => {
    const next = await requestCategories(force);
    if (next && isMountedRef.current) setCategories(next);
  }, [requestCategories]);

  useEffect(() => {
    if (memoryAdminCategoriesCache) return;
    let active = true;
    void requestCategories(false).then((next) => {
      if (active && next && isMountedRef.current) setCategories(next);
    });
    return () => { active = false; };
  }, [requestCategories]);

  const refreshCategories = useCallback(async () => {
    clearAdminCategoriesCache();
    await loadCategories(true);
  }, [loadCategories]);

  const activeRequestRef = useRef<string>("");
  const requestSeqRef = useRef<number>(0);

  type TicketsResult = { kind: "no-token" | "stale" } | { kind: "ok"; tickets: AdminTicketItemData[]; total: number } | { kind: "error"; message: string };

  const requestTickets = useCallback(async (): Promise<TicketsResult> => {
    const token = getToken();
    if (!token) return { kind: "no-token" };
    const key = `${activeTab}:${catFilter}:${sortBy}:${debouncedQ}:${page}:${pageSize}`;
    const seq = ++requestSeqRef.current;
    activeRequestRef.current = key;
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(pageSize), sort: sortBy });
      params.set("deleted", activeTab === "deleted" ? "true" : "false");
      if (activeTab !== "deleted" && activeTab !== "all") params.set("status", activeTab);
      if (catFilter !== "") params.set("category", catFilter);
      if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
      const r = await fetchWithRetry(`${API_BASE}/api/admin/tickets?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } });
      const d = (await r.json().catch(() => ({}))) as TicketListResponse;
      if (!r.ok) throw new Error(extractApiErrorCode(d, "ERR_TICKET_NOT_FOUND"));
      const parsedTickets = d?.tickets || [];
      const parsedTotal = d?.total || 0;
      memoryTicketsListCache.set(key, { tickets: parsedTickets, total: parsedTotal });
      return activeRequestRef.current === key && requestSeqRef.current === seq ? { kind: "ok", tickets: parsedTickets, total: parsedTotal } : { kind: "stale" };
    } catch (e: unknown) {
      return activeRequestRef.current === key && requestSeqRef.current === seq ? { kind: "error", message: e instanceof Error ? e.message : "ERR_TICKET_NOT_FOUND" } : { kind: "stale" };
    }
  }, [page, sortBy, activeTab, catFilter, debouncedQ, pageSize]);

  const applyTicketsResult = useCallback((result: TicketsResult) => {
    if (!isMountedRef.current || result.kind === "stale") return;
    if (result.kind === "ok") { setTickets(result.tickets); setTotal(result.total); setError(null); }
    else if (result.kind === "error") setError(result.message);
    setLoading(false);
  }, []);

  const [prevListKey, setPrevListKey] = useState(cacheKey);
  if (prevListKey !== cacheKey) {
    setPrevListKey(cacheKey);
    const cached = memoryTicketsListCache.get(cacheKey);
    if (cached) { setTickets(cached.tickets); setTotal(cached.total); setLoading(false); }
    else setLoading(true);
    setError(null);
  }

  const load = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) setLoading(true);
    setError(null);
    applyTicketsResult(await requestTickets());
  }, [requestTickets, applyTicketsResult]);

  useEffect(() => {
    let active = true;
    void requestTickets().then((result) => { if (active) applyTicketsResult(result); });
    return () => { active = false; };
  }, [requestTickets, applyTicketsResult]);

  const requestCounts = useCallback(async (): Promise<TicketCounts | null> => {
    const token = getToken();
    if (!token) return null;
    try {
      const r = await fetchWithRetry(`${API_BASE}/api/admin/tickets/counts`, { headers: { Authorization: `Bearer ${token}` } });
      const d = (await r.json().catch(() => ({}))) as TicketCountsResponse;
      if (r.ok && d) {
        const parsed: TicketCounts = {
          all: (d.byStatus?.open || 0) + (d.byStatus?.pending || 0) + (d.byStatus?.resolved || 0) + (d.byStatus?.closed || 0),
          open: d.byStatus?.open || 0, pending: d.byStatus?.pending || 0, resolved: d.byStatus?.resolved || 0, closed: d.byStatus?.closed || 0, deleted: d.deleted || 0,
        };
        memoryAdminCountsCache = parsed;
        return parsed;
      }
      return null;
    } catch (err) {
      console.error("Failed to load admin ticket counts:", err);
      return null;
    }
  }, []);

  const loadCounts = useCallback(async () => {
    if (!memoryAdminCountsCache) setCountsLoading(true);
    const parsed = await requestCounts();
    if (isMountedRef.current) { if (parsed) setCounts(parsed); setCountsLoading(false); }
  }, [requestCounts]);

  useEffect(() => {
    let active = true;
    void requestCounts().then((parsed) => {
      if (!active || !isMountedRef.current) return;
      if (parsed) setCounts(parsed);
      setCountsLoading(false);
    });
    return () => { active = false; };
  }, [requestCounts]);

  const handleTicketAction = async (action: string, id: string) => {
    const token = getToken();
    if (!token) return;

    let bodyPayload: Record<string, unknown> | null = null;
    if (action === "close" || action === "resolve" || action === "reopen") {
      const mappedStatus = action === "reopen" ? "open" : action === "close" ? "closed" : "resolved";
      bodyPayload = { status: mappedStatus };
    } else if (action === "delete") {
      bodyPayload = { deletedByUser: true };
    } else if (action === "restore") {
      bodyPayload = { deletedByUser: false };
    }

    if (!bodyPayload) return;

    const r = await fetchWithRetry(`${API_BASE}/api/admin/tickets/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(bodyPayload),
    });

    if (!r.ok) {
      const d = (await r.json().catch(() => ({}))) as unknown;
      throw new Error(extractApiErrorCode(d, "ERR_TICKET_VALIDATION_FAILED"));
    }

    if ((activeTab === "deleted" && action === "restore") || (activeTab !== "deleted" && action === "delete")) {
      setTickets((prev) => prev.filter((item) => item.id !== id));
      setTotal((prev) => Math.max(0, prev - 1));
    }

    memoryTicketsListCache.clear();
    await Promise.all([load({ silent: true }), loadCounts()]);
  };

  return {
    tickets,
    total,
    loading,
    error,
    categories,
    counts,
    countsLoading,
    handleTicketAction,
    refreshCategories,
    reload: load,
  };
}
