"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, useRef } from "react";
import type { SupportTicket, TicketMessage } from "@/components/tickets/types";
import { API_BASE, getToken } from "@/components/tickets/utils";
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { extractApiErrorCode } from "@/utils/api/parseApiError";
import { registerClientCache } from "@/utils/clientCaches";
import {
  appendUniqueMessage,
  deduplicateMessages,
  isTerminalTicketError,
  mergeTicketUpdate,
  prependUniqueMessages,
  resolveTicketParamId,
} from "./ticketDetailHelpers";
import { useTicketStream, type TicketUpdateData } from "./useTicketStream";

export interface UseTicketDetailReturn {
  ticket: SupportTicket | null;
  messages: TicketMessage[];
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  replying: boolean;
  statusBusy: boolean;
  fetchTicket: (silent?: boolean) => Promise<void>;
  loadMoreMessages: () => Promise<void>;
  sendReply: (text: string) => Promise<{ ok: boolean; error?: string }>;
  updateStatus: (action: "resolved" | "reopen" | "resolve") => Promise<{ ok: boolean; error?: string }>;
}

const detailCache = new Map<string, SupportTicket>();
const messagesCache = new Map<string, TicketMessage[]>();

export function clearTicketDetailCache(id?: string): void {
  if (id) { detailCache.delete(id); messagesCache.delete(id); } else { detailCache.clear(); messagesCache.clear(); }
}
registerClientCache(() => clearTicketDetailCache());

export function useTicketDetail(id: string): UseTicketDetailReturn {
  const resolvedId = resolveTicketParamId(id);
  const tErrorBackend = useTranslations("BackendErrors");

  const [ticket, setTicket] = useState<SupportTicket | null>(() => detailCache.get(resolvedId) || null);
  const [messages, setMessages] = useState<TicketMessage[]>(() => messagesCache.get(resolvedId) || []);
  const [loading, setLoading] = useState<boolean>(() => !detailCache.has(resolvedId));
  const [error, setError] = useState<string | null>(null);

  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [replying, setReplying] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const isMountedRef = useRef(true);
  const loadedIdRef = useRef<string | null>(null);
  useEffect(() => { isMountedRef.current = true; return () => { isMountedRef.current = false; }; }, []);

  const getErrorMessage = useCallback((err: unknown, fallback = "ERR_INTERNAL_SERVER"): string => {
    const code = typeof err === "string"
      ? err
      : extractApiErrorCode(typeof err === "object" && err !== null && "error" in err ? err : { error: err }, fallback);
    return tErrorBackend.has(code) ? tErrorBackend(code) : code;
  }, [tErrorBackend]);

  const fetchTicket = useCallback(
    async (silent = false) => {
      if (!resolvedId) return;
      if (!silent) {
        if (!detailCache.has(resolvedId)) {
          setLoading(true);
        }
        setError(null);
      }

      const token = getToken();
      if (!token) {
        if (isMountedRef.current) {
          setError("ERR_UNAUTHORIZED");
          setLoading(false);
        }
        return;
      }

      try {
        const safeId = encodeURIComponent(resolvedId);
        const [tRes, mRes] = await Promise.all([
          fetchWithRetry(`${API_BASE}/api/tickets/${safeId}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetchWithRetry(`${API_BASE}/api/tickets/${safeId}/messages?limit=50`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        const tData = (await tRes.json().catch(() => ({}))) as SupportTicket & { error?: { code?: string } | string };
        const mData = (await mRes.json().catch(() => ({}))) as { messages?: TicketMessage[]; hasMore?: boolean };

        if (!tRes.ok) {
          const fallback = tRes.status === 404 ? "ERR_TICKET_NOT_FOUND" : tRes.status === 403 ? "ERR_TICKET_FORBIDDEN" : "failedToLoadTicket";
          throw new Error(extractApiErrorCode(tData, fallback));
        }
        if (loadedIdRef.current !== resolvedId) return;

        detailCache.set(resolvedId, tData);
        if (isMountedRef.current) {
          setTicket(tData);
          setError(null);
        }

        if (mRes.ok) {
          const uniqueMsgs = deduplicateMessages(Array.isArray(mData) ? mData : mData.messages || []);
          messagesCache.set(resolvedId, uniqueMsgs);
          if (isMountedRef.current) {
            setMessages(uniqueMsgs);
            setHasMore(Boolean(mData.hasMore));
          }
        }
      } catch (err: unknown) {
        if (isMountedRef.current && loadedIdRef.current === resolvedId) {
          const rawCode = err instanceof Error ? err.message : "failedToLoadTicket";
          setError(rawCode);
        }
      } finally {
        if (!silent && isMountedRef.current && loadedIdRef.current === resolvedId) {
          setLoading(false);
        }
      }
    },
    [resolvedId]
  );

  useEffect(() => {
    if (!resolvedId) return;
    if (loadedIdRef.current === resolvedId) return;
    loadedIdRef.current = resolvedId;
    setTicket(detailCache.get(resolvedId) || null);
    setMessages(messagesCache.get(resolvedId) || []);
    setHasMore(false);
    setError(null);
    fetchTicket();
  }, [resolvedId, fetchTicket]);

  const handleStreamMessage = useCallback(
    (newMsg: TicketMessage) => {
      if (!isMountedRef.current) return;
      setMessages((prev) => {
        const updated = appendUniqueMessage(prev, newMsg);
        if (!updated) return prev;
        messagesCache.set(resolvedId, updated);
        return updated;
      });
      setTicket((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, updatedAt: newMsg.createdAt };
        detailCache.set(resolvedId, updated);
        return updated;
      });
    },
    [resolvedId]
  );

  const handleStreamUpdate = useCallback(
    (data: TicketUpdateData) => {
      if (!isMountedRef.current) return;
      if (data.deleted || data.deletedByUser) {
        clearTicketDetailCache(resolvedId);
        setTicket(null);
        setError("ERR_TICKET_DELETED");
        return;
      }
      setTicket((prev) => {
        if (!prev) return prev;
        const updated = mergeTicketUpdate(prev, data);
        detailCache.set(resolvedId, updated);
        return updated;
      });
    },
    [resolvedId]
  );

  const handleStreamReconnect = useCallback(() => {
    if (isTerminalTicketError(error)) return;
    fetchTicket(true);
  }, [fetchTicket, error]);

  useTicketStream(resolvedId, {
    onMessage: handleStreamMessage,
    onStatus: (st) => handleStreamUpdate({ status: st }),
    onUpdate: handleStreamUpdate,
    onReconnect: handleStreamReconnect,
  });

  const loadMoreMessages = async () => {
    if (loadingMore || !hasMore || messages.length === 0) return;
    setLoadingMore(true);
    const oldestId = messages[0].id;
    try {
      const token = getToken();
      const r = await fetchWithRetry(
        `${API_BASE}/api/tickets/${encodeURIComponent(resolvedId)}/messages?limit=50&before=${encodeURIComponent(oldestId)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const d = (await r.json().catch(() => ({}))) as {
        messages?: TicketMessage[];
        hasMore?: boolean;
      };
      if (r.ok && isMountedRef.current) {
        const newMsgs = Array.isArray(d) ? d : d.messages || [];
        setMessages((prev) => {
          const updated = prependUniqueMessages(prev, newMsgs);
          messagesCache.set(resolvedId, updated);
          return updated;
        });
        setHasMore(Boolean(d.hasMore));
      }
    } catch (err) {
      console.error("Failed to load older ticket messages:", err);
    }
    if (isMountedRef.current) {
      setLoadingMore(false);
    }
  };

  const sendReply = async (text: string) => {
    const value = text.trim();
    if (!value || replying) return { ok: false };
    setReplying(true);
    try {
      const token = getToken();
      const r = await fetchWithRetry(`${API_BASE}/api/tickets/${encodeURIComponent(resolvedId)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ body: value }),
      });
      const d = (await r.json().catch(() => ({}))) as { message?: TicketMessage; error?: unknown };
      if (!r.ok) return { ok: false, error: getErrorMessage(extractApiErrorCode(d)) };
      if (d.message && isMountedRef.current) {
        const newMsg = d.message;
        setMessages((prev) => {
          const updated = appendUniqueMessage(prev, newMsg);
          if (!updated) return prev;
          messagesCache.set(resolvedId, updated);
          return updated;
        });
      }
      return { ok: true };
    } catch (e: unknown) {
      return { ok: false, error: getErrorMessage(e) };
    } finally {
      if (isMountedRef.current) setReplying(false);
    }
  };

  const updateStatus = async (action: "resolved" | "reopen" | "resolve") => {
    if (statusBusy) return { ok: false };
    setStatusBusy(true);
    const normalizedAction = action === "resolve" ? "resolved" : action;
    try {
      const token = getToken();
      const r = await fetchWithRetry(`${API_BASE}/api/tickets/${encodeURIComponent(resolvedId)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: normalizedAction }),
      });
      const d = (await r.json().catch(() => ({}))) as { status?: string; error?: unknown };
      if (!r.ok) return { ok: false, error: getErrorMessage(extractApiErrorCode(d)) };
      await fetchTicket(true);
      return { ok: true };
    } catch (e: unknown) {
      return { ok: false, error: getErrorMessage(e) };
    } finally {
      if (isMountedRef.current) setStatusBusy(false);
    }
  };

  return {
    ticket,
    messages,
    loading,
    error,
    hasMore,
    loadingMore,
    replying,
    statusBusy,
    fetchTicket,
    loadMoreMessages,
    sendReply,
    updateStatus,
  };
}
