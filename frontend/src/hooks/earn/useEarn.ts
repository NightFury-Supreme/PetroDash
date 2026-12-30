"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, useRef } from "react";
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { createApiUrl } from "@/utils/api/createApiUrl";
import { extractApiErrorCode } from "@/utils/api/parseApiError";
import { registerClientCache } from "@/utils/clientCaches";
import { updateCachedUser } from "@/utils/userCache";
import type { EarnApiResponse, EarnMethod, EarnStartResponse } from "./types";

export * from "./types";

let memoryCache: EarnApiResponse | null = null;
let inFlightPromise: Promise<EarnApiResponse> | null = null;

export function clearEarnCache(): void {
  memoryCache = null;
  inFlightPromise = null;
}

registerClientCache(clearEarnCache);

function syncCoins(coins: number) {
  updateCachedUser({ coins });
  window.dispatchEvent(new CustomEvent("coins:update", { detail: { coins } }));
}

async function parseJson<T>(res: Response, label: string): Promise<T> {
  try {
    return (await res.json()) as T;
  } catch (err) {
    console.error(`Failed to parse ${label}:`, err);
    return {} as T;
  }
}

function fetchEarnPayload(token: string, force = false): Promise<EarnApiResponse> {
  if (!force && inFlightPromise) return inFlightPromise;
  const requestRef: { current?: Promise<EarnApiResponse> } = {};
  const request = (async () => {
    try {
      const r = await fetchWithRetry(createApiUrl("/api/earn").toString(), {
        headers: { Authorization: `Bearer ${token}`, "Cache-Control": "no-cache", Pragma: "no-cache" },
        noDedup: force,
        ...(force ? { cache: "no-store" as const } : {}),
      });
      const d = await parseJson<EarnApiResponse & { error?: unknown }>(r, "earn response");
      if (!r.ok) throw new Error(extractApiErrorCode(d, "failedToLoadEarnInfo"));
      memoryCache = d;
      syncCoins(Number(d.userCoins ?? d.coins ?? 0));
      return d;
    } finally {
      if (inFlightPromise === requestRef.current) inFlightPromise = null;
    }
  })();
  requestRef.current = request;
  inFlightPromise = request;
  return request;
}

export function useEarn() {
  const tError = useTranslations("GlobalErrors");
  const tErrorRef = useRef(tError);
  useEffect(() => {
    tErrorRef.current = tError;
  }, [tError]);

  const [data, setData] = useState<EarnApiResponse | null>(() => memoryCache);
  const [loading, setLoading] = useState<boolean>(() => !memoryCache);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState<EarnMethod | null>(null);
  const [claiming, setClaiming] = useState<string | null>(null);
  const [linkingDiscord, setLinkingDiscord] = useState(false);

  const refresh = useCallback(async (opts?: { force?: boolean }): Promise<EarnApiResponse | null> => {
    const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
    if (!token) {
      setData(null);
      memoryCache = null;
      setError(tErrorRef.current("notAuthenticated"));
      setLoading(false);
      return null;
    }
    if (!memoryCache) setLoading(true);
    setError(null);
    try {
      const d = await fetchEarnPayload(token, Boolean(opts?.force));
      setData(d);
      return d;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : tErrorRef.current("failedToLoadEarnInfo"));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
    if (!token) {
      void Promise.resolve().then(() => {
        if (!active) return;
        setLoading(false);
        setError(tErrorRef.current("notAuthenticated"));
      });
      return () => { active = false; };
    }
    void fetchEarnPayload(token, false)
      .then((d) => { if (active) { setData(d); setError(null); } })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : tErrorRef.current("failedToLoadEarnInfo")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!data?.config?.linkvertise?.enabled || !data?.status?.linkvertise) return;
    const lvStatus = data.status.linkvertise;
    if (lvStatus.state !== "waiting") return;
    const availMs = lvStatus.availableAt ? new Date(lvStatus.availableAt).getTime() : NaN;
    const delayMs = Number.isFinite(availMs)
      ? Math.max(1000, Math.min(10000, availMs - Date.now() + 500))
      : 10000;
    const id = window.setTimeout(() => {
      if (document.visibilityState === "hidden") return;
      void refresh({ force: true });
    }, delayMs);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh({ force: true });
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [data?.config?.linkvertise?.enabled, data?.status?.linkvertise, refresh]);

  const start = useCallback(async (method: "linkvertise") => {
    setStarting(method);
    try {
      const t = localStorage.getItem("auth_token");
      if (!t) throw new Error(tErrorRef.current("notAuthenticated"));
      const r = await fetchWithRetry(createApiUrl(`/api/earn/${encodeURIComponent(method)}/start`).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
        body: JSON.stringify({}),
      });
      const d = await parseJson<EarnStartResponse & { error?: unknown }>(r, "earn start response");
      if (!r.ok) throw new Error(extractApiErrorCode(d, "failedToStart"));

      await refresh({ force: true });
      return d;
    } finally {
      setStarting(null);
    }
  }, [refresh]);

  const claim = useCallback(async (method: "linkvertise", sessionId: string, extra?: { hash?: string }) => {
    setClaiming(method);
    try {
      const t = localStorage.getItem("auth_token");
      if (!t) throw new Error(tErrorRef.current("notAuthenticated"));
      const payload: { sessionId: string; hash?: string } = {
        sessionId,
        ...(extra?.hash ? { hash: extra.hash } : {}),
      };
      const r = await fetchWithRetry(createApiUrl(`/api/earn/${encodeURIComponent(method)}/claim`).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
        body: JSON.stringify(payload),
      });
      const d = await parseJson<{ ok?: boolean; error?: unknown; coinsAfter?: number; rewardCoins?: number }>(r, "earn claim response");
      if (!r.ok) throw new Error(extractApiErrorCode(d, "ERR_EARN_CLAIM_FAILED"));

      syncCoins(Number(d?.coinsAfter ?? 0));
      window.dispatchEvent(new CustomEvent("user:refresh"));
      await refresh({ force: true });
      return d as { ok: boolean; coinsAfter: number; rewardCoins: number };
    } finally {
      setClaiming(null);
    }
  }, [refresh]);

  const claimDiscord = useCallback(async (serverId: string) => {
    setClaiming(`discord:${serverId}`);
    try {
      const t = localStorage.getItem("auth_token");
      if (!t) throw new Error(tErrorRef.current("notAuthenticated"));
      const r = await fetchWithRetry(
        createApiUrl(`/api/earn/discord/${encodeURIComponent(serverId)}/claim`).toString(),
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
        }
      );
      const d = await parseJson<{ ok?: boolean; error?: unknown; coinsAfter?: number; rewardCoins?: number }>(r, "earn claim response");
      if (!r.ok) throw new Error(extractApiErrorCode(d, "ERR_EARN_CLAIM_FAILED"));

      syncCoins(Number(d?.coinsAfter ?? 0));
      window.dispatchEvent(new CustomEvent("user:refresh"));
      await refresh({ force: true });
      return d as { ok: boolean; coinsAfter: number; rewardCoins: number };
    } finally {
      setClaiming(null);
    }
  }, [refresh]);

  const linkDiscord = useCallback(async () => {
    setLinkingDiscord(true);
    try {
      const t = localStorage.getItem("auth_token");
      if (!t) throw new Error(tErrorRef.current("notAuthenticated"));
      const r = await fetchWithRetry(createApiUrl("/api/oauth/discord/link").toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
        body: JSON.stringify({ redirect: "/earn" }),
      });
      const d = await parseJson<{ url?: string; error?: unknown }>(r, "discord link response");
      if (!r.ok || !d.url || !d.url.startsWith("/api/")) {
        throw new Error(extractApiErrorCode(d, "ERR_EARN_DISCORD_OAUTH_DISABLED"));
      }
      const target = createApiUrl(d.url as `/api/${string}`).toString();
      window.location.assign(target);
    } finally {
      setLinkingDiscord(false);
    }
  }, []);

  return {
    data,
    loading,
    error,
    refresh,
    start,
    claim,
    claimDiscord,
    linkDiscord,
    starting,
    claiming,
    linkingDiscord,
    setError,
  };
}
