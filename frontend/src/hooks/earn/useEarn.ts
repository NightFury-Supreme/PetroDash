"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, useRef } from "react";
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { createApiUrl } from "@/utils/api/createApiUrl";
import { extractApiErrorCode } from "@/utils/api/parseApiError";
import { registerClientCache } from "@/utils/clientCaches";
import { updateCachedUser } from "@/utils/userCache";

export type EarnMethod = "linkvertise";

export interface EarnMethodConfig {
  enabled: boolean;
  coins: number;
  cooldownSeconds: number;
  waitSeconds: number;
  maxClaimsPerDay: number;
  url?: string;
}

export interface EarnConfig {
  enabled: boolean;
  linkvertise: EarnMethodConfig;
}

export interface EarnMethodStatus {
  state: string;
  sessionId: string | null;
  rewardCoins: number;
  availableAt: string | null;
  cooldownUntil: string | null;
  retryAfterSeconds: number;
  todayClaims: number;
  maxClaimsPerDay: number;
  remainingToday: number;
}

export interface EarnApiResponse {
  userCoins?: number;
  coins?: number;
  config: EarnConfig;
  status: Record<EarnMethod, EarnMethodStatus>;
}

export interface EarnStartResponse {
  sessionId?: string;
  status?: string;
  linkvertise?: {
    url: string;
    sessionSecret?: string;
  };
}

let memoryCache: EarnApiResponse | null = null;
let inFlightPromise: Promise<EarnApiResponse> | null = null;

export function clearEarnCache(): void {
  memoryCache = null;
  inFlightPromise = null;
}

registerClientCache(clearEarnCache);

const lvSecretKey = (sessionId: string) => `earn_lv_secret_${sessionId}`;
const lvUrlKey = (sessionId: string) => `earn_lv_url_${sessionId}`;

function fetchEarnPayload(token: string, force = false): Promise<EarnApiResponse> {
  if (!force && inFlightPromise) return inFlightPromise;
  const requestRef: { current?: Promise<EarnApiResponse> } = {};
  const request = (async () => {
    try {
      const r = await fetchWithRetry(createApiUrl("/api/earn").toString(), {
        headers: { Authorization: `Bearer ${token}`, "Cache-Control": "no-cache", Pragma: "no-cache" },
      });
      const d = (await r.json().catch((err) => {
        console.error("Failed to parse earn response:", err);
        return {};
      })) as EarnApiResponse & { error?: unknown };
      if (!r.ok) throw new Error(extractApiErrorCode(d, "failedToLoadEarnInfo"));
      memoryCache = d;
      const coinCount = Number(d.userCoins ?? d.coins ?? 0);
      updateCachedUser({ coins: coinCount });
      window.dispatchEvent(new CustomEvent("coins:update", { detail: { coins: coinCount } }));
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
  const [claiming, setClaiming] = useState<EarnMethod | null>(null);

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
    const enabled = Boolean(data?.config?.linkvertise?.enabled);
    if (!enabled) return;
    const s = data?.status;
    if (!s) return;

    const inProgress = Object.values(s).some((x) => x?.state === "waiting");
    if (!inProgress) return;

    const id = window.setInterval(() => {
      void refresh({ force: true });
    }, 10000);
    return () => window.clearInterval(id);
  }, [data?.config?.linkvertise?.enabled, data?.status, refresh]);

  const start = useCallback(
    async (method: EarnMethod) => {
      setStarting(method);
      try {
        const t = localStorage.getItem("auth_token");
        if (!t) throw new Error(tErrorRef.current("notAuthenticated"));

        const targetUrl = typeof window !== "undefined"
          ? `${window.location.origin}${window.location.pathname}`
          : undefined;

        const r = await fetchWithRetry(
          createApiUrl(`/api/earn/${encodeURIComponent(method)}/start`).toString(),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${t}`,
            },
            body: JSON.stringify(targetUrl ? { targetUrl } : {}),
          }
        );
        const d = (await r.json().catch((err) => {
          console.error("Failed to parse earn start response:", err);
          return {};
        })) as EarnStartResponse & { error?: unknown };
        if (!r.ok) {
          throw new Error(extractApiErrorCode(d, "failedToStart"));
        }

        if (d?.linkvertise?.sessionSecret && d?.sessionId) {
          try {
            localStorage.setItem(lvSecretKey(d.sessionId), btoa(d.linkvertise.sessionSecret));
          } catch (storageErr) {
            console.warn("Failed to persist earn session secret:", storageErr);
          }
        }

        if (method === "linkvertise" && d?.linkvertise?.url && d?.sessionId) {
          try {
            localStorage.setItem(lvUrlKey(d.sessionId), d.linkvertise.url);
          } catch (storageErr) {
            console.warn("Failed to persist earn URL:", storageErr);
          }
        }

        await refresh({ force: true });
        return d;
      } finally {
        setStarting(null);
      }
    },
    [refresh]
  );

  const claim = useCallback(
    async (method: EarnMethod, sessionId: string, extra?: { hash?: string }) => {
      setClaiming(method);
      try {
        const t = localStorage.getItem("auth_token");
        if (!t) throw new Error(tErrorRef.current("notAuthenticated"));

        const payload: { sessionId: string; secret?: string; hash?: string } = { sessionId };
        if (method === "linkvertise") {
          const rawSecret = localStorage.getItem(lvSecretKey(sessionId));
          payload.secret = rawSecret ? atob(rawSecret) : "";
          if (extra?.hash) payload.hash = extra.hash;
        }

        const r = await fetchWithRetry(
          createApiUrl(`/api/earn/${encodeURIComponent(method)}/claim`).toString(),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${t}`,
            },
            body: JSON.stringify(payload),
          }
        );
        const d = (await r.json().catch((err) => {
          console.error("Failed to parse earn claim response:", err);
          return {};
        })) as {
          ok?: boolean;
          error?: unknown;
          coins?: number;
          rewardCoins?: number;
        };
        if (!r.ok) {
          throw new Error(extractApiErrorCode(d, "ERR_EARN_CLAIM_FAILED"));
        }

        const newCoins = Number(d?.coins ?? 0);
        updateCachedUser({ coins: newCoins });
        window.dispatchEvent(new CustomEvent("coins:update", { detail: { coins: newCoins } }));
        window.dispatchEvent(new CustomEvent("user:refresh"));

        if (method === "linkvertise") {
          try {
            localStorage.removeItem(lvSecretKey(sessionId));
            localStorage.removeItem(lvUrlKey(sessionId));
          } catch (storageErr) {
            console.warn("Failed to clear earn session keys:", storageErr);
          }
        }

        await refresh({ force: true });
        return d as { ok: boolean; coins: number; rewardCoins: number };
      } finally {
        setClaiming(null);
      }
    },
    [refresh]
  );

  return {
    data,
    loading,
    error,
    refresh,
    start,
    claim,
    starting,
    claiming,
    setError,
  };
}
