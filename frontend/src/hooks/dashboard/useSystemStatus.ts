'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { registerClientCache } from '@/utils/clientCaches';

export interface NodeStatusItem {
  id: string;
  name: string;
  region: string;
  status: string;
  uptime: number;
  ping: number | null;
  history: Array<{
    date: string;
    status: string;
    uptime: number;
    downtimeMinutes: number;
  }>;
}

export interface SystemStatusData {
  globalUptime: number;
  panel: {
    status: string;
    uptime: number;
    ping: number | null;
    history: Array<{
      date: string;
      status: string;
      uptime: number;
      downtimeMinutes: number;
    }>;
  };
  nodes: NodeStatusItem[];
}

let memoryCache: SystemStatusData | null = null;
let inFlightPromise: Promise<SystemStatusData> | null = null;
const subscribers = new Set<(data: SystemStatusData) => void>();
let activeSubscribers = 0;
let sharedEventSource: EventSource | null = null;
let teardownTimeout: ReturnType<typeof setTimeout> | null = null;
let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
let stabilityTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectDelay = 2000;

export function clearSystemStatusCache(): void {
  memoryCache = null;
  inFlightPromise = null;
  stopSharedStream();
}

registerClientCache(clearSystemStatusCache);

async function fetchInitialStatus(): Promise<SystemStatusData> {
  if (inFlightPromise) return inFlightPromise;

  const requestRef: { current?: Promise<SystemStatusData> } = {};
  const request = (async () => {
    try {
      const res = await fetchWithRetry(createApiUrl('/api/status').toString(), { timeoutMs: 8000 });
      if (!res.ok) throw new Error('ERR_STATUS_FETCH_FAILED');
      const jsonData: SystemStatusData = await res.json();
      memoryCache = jsonData;
      subscribers.forEach((cb) => cb(jsonData));
      return jsonData;
    } finally {
      if (inFlightPromise === requestRef.current) inFlightPromise = null;
    }
  })();

  requestRef.current = request;
  inFlightPromise = request;
  return request;
}

function startSharedStream() {
  if (sharedEventSource) return;

  const connect = () => {
    if (activeSubscribers === 0) return;

    try {
      const es = new EventSource(createApiUrl('/api/status/stream').toString());
      sharedEventSource = es;

      if (stabilityTimer) clearTimeout(stabilityTimer);
      stabilityTimer = setTimeout(() => {
        reconnectDelay = 2000;
        stabilityTimer = null;
      }, 30000);

      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload?.data && (payload.type === 'STATUS_UPDATED' || payload.type === 'STATUS_SNAPSHOT')) {
            memoryCache = payload.data;
            subscribers.forEach((cb) => cb(payload.data));
          }
        } catch (err) {
          console.warn('Failed to parse system status SSE payload:', err);
        }
      };

      es.onerror = () => {
        if (stabilityTimer) {
          clearTimeout(stabilityTimer);
          stabilityTimer = null;
        }
        if (sharedEventSource === es) {
          es.close();
          sharedEventSource = null;

          if (activeSubscribers > 0 && !reconnectTimeout) {
            const jitter = Math.random() * 1000;
            reconnectDelay = Math.min(reconnectDelay * 1.5, 30000);
            reconnectTimeout = setTimeout(() => {
              reconnectTimeout = null;
              connect();
            }, reconnectDelay + jitter);
          }
        }
      };
    } catch (err) {
      console.error('Failed to open system status SSE stream:', err);
      if (activeSubscribers > 0 && !reconnectTimeout) {
        reconnectDelay = Math.min(reconnectDelay * 1.5, 30000);
        reconnectTimeout = setTimeout(() => {
          reconnectTimeout = null;
          connect();
        }, reconnectDelay);
      }
    }
  };

  connect();
}

function stopSharedStream() {
  if (teardownTimeout) {
    clearTimeout(teardownTimeout);
    teardownTimeout = null;
  }
  if (stabilityTimer) {
    clearTimeout(stabilityTimer);
    stabilityTimer = null;
  }
  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }
  if (sharedEventSource) {
    sharedEventSource.close();
    sharedEventSource = null;
  }
  reconnectDelay = 2000;
}

export function useSystemStatus(_pollIntervalMs?: number) {
  const [data, setData] = useState<SystemStatusData | null>(memoryCache);
  const [loading, setLoading] = useState(!memoryCache);
  const [error, setError] = useState<string | null>(null);
  const isMountedRef = useRef(true);

  const refresh = useCallback(async () => {
    if (!memoryCache) setLoading(true);
    try {
      const result = await fetchInitialStatus();
      if (isMountedRef.current) {
        setData(result);
        setError(null);
      }
    } catch (err: unknown) {
      if (isMountedRef.current) {
        const msg = err instanceof Error ? err.message : 'ERR_STATUS_FETCH_FAILED';
        setError(msg);
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    activeSubscribers++;

    if (teardownTimeout) {
      clearTimeout(teardownTimeout);
      teardownTimeout = null;
    }

    const onStatusUpdate = (nextData: SystemStatusData) => {
      if (isMountedRef.current) {
        setData(nextData);
        setLoading(false);
        setError(null);
      }
    };

    const onLogout = () => {
      stopSharedStream();
    };

    subscribers.add(onStatusUpdate);
    window.addEventListener('auth:logout', onLogout);

    if (!memoryCache) {
      fetchInitialStatus()
        .then((result) => {
          if (isMountedRef.current) {
            setData(result);
            setError(null);
          }
        })
        .catch((err: unknown) => {
          if (isMountedRef.current) {
            setError(err instanceof Error ? err.message : 'ERR_STATUS_FETCH_FAILED');
          }
        })
        .finally(() => {
          if (isMountedRef.current) {
            setLoading(false);
          }
        });
    }

    if (activeSubscribers === 1) {
      startSharedStream();
    }

    return () => {
      isMountedRef.current = false;
      window.removeEventListener('auth:logout', onLogout);
      subscribers.delete(onStatusUpdate);
      activeSubscribers--;
      if (activeSubscribers === 0) {
        teardownTimeout = setTimeout(() => {
          if (activeSubscribers === 0) {
            stopSharedStream();
          }
        }, 200);
      }
    };
  }, [refresh]);

  return { data, loading, error, refresh };
}
