'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { serverManageRequest } from './serverManageApi';
import { sanitizeConsoleLine } from '@/components/server/manage/ansiParser';
import {
  MAX_CONSOLE_LINES,
  RETRY_DELAYS_MS,
  HTTP_POLL_INTERVAL_MS,
  NON_RETRYABLE_ERRORS,
  buildConsoleWsUrl,
  parseWsFrame,
  applyWsStats,
  appendStatsPoint,
} from './consoleWs';
import type { ServerStatsPoint } from './consoleWs';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import type { PowerSignal, ServerManageMode, ServerRuntimeStats } from './types';

export type ConsoleStatus = 'disconnected' | 'connecting' | 'connected';

interface UseServerConsoleOptions {
  mode: ServerManageMode;
  serverId: string;
  enabled: boolean;
  onError?: (code: string) => void;
}

export function useServerConsole({ mode, serverId, enabled, onError }: UseServerConsoleOptions) {
  const [stats, setStats] = useState<ServerRuntimeStats | null>(null);
  const [history, setHistory] = useState<ServerStatsPoint[]>([]);
  const [lines, setLines] = useState<string[]>([]);
  const [wsStatus, setWsStatus] = useState<ConsoleStatus>('disconnected');
  const [sendingPower, setSendingPower] = useState<PowerSignal | null>(null);
  const [sendingCommand, setSendingCommand] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const statsRef = useRef<ServerRuntimeStats | null>(null);
  const mountedRef = useRef(true);
  const wsStatusRef = useRef<ConsoleStatus>('disconnected');
  const connectingRef = useRef(false);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const manualDisconnectRef = useRef(false);
  const openSocketRef = useRef<() => Promise<void>>(async () => {});
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const setStatusSafe = useCallback((next: ConsoleStatus) => { wsStatusRef.current = next; if (mountedRef.current) setWsStatus(next); }, []);
  const clearRetryTimer = useCallback(() => { if (retryTimerRef.current) { clearTimeout(retryTimerRef.current); retryTimerRef.current = null; } }, []);

  const appendLine = useCallback((raw: string) => {
    const clean = sanitizeConsoleLine(String(raw ?? ''));
    if (!clean) return;
    setLines((prev) => {
      const next = [...prev, clean];
      return next.length > MAX_CONSOLE_LINES ? next.slice(next.length - MAX_CONSOLE_LINES) : next;
    });
  }, []);

  const fetchStats = useCallback(async () => {
    if (!enabled) return;
    try {
      const data = await serverManageRequest<ServerRuntimeStats>(mode, serverId, '/resources');
      if (mountedRef.current) {
        statsRef.current = data;
        setStats(data);
        setHistory((h) => appendStatsPoint(h, data));
      }
    } catch (err) {
      if (mountedRef.current && err instanceof Error) onErrorRef.current?.(err.message);
    }
  }, [enabled, mode, serverId]);

  const disconnectWs = useCallback((manual = false) => {
    manualDisconnectRef.current = manual;
    clearRetryTimer();
    connectingRef.current = false;
    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onmessage = null;
      wsRef.current.onerror = null;
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    setStatusSafe('disconnected');
  }, [clearRetryTimer, setStatusSafe]);

  const scheduleReconnect = useCallback(() => {
    if (manualDisconnectRef.current || !mountedRef.current || !enabled) return;
    const delay = RETRY_DELAYS_MS[Math.min(retryCountRef.current, RETRY_DELAYS_MS.length - 1)];
    retryCountRef.current += 1;
    clearRetryTimer();
    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null;
      if (mountedRef.current && !manualDisconnectRef.current && enabled) {
        void openSocketRef.current();
      }
    }, delay);
  }, [clearRetryTimer, enabled]);

  const openSocket = useCallback(async () => {
    if (!enabled || connectingRef.current || wsStatusRef.current === 'connected') return;
    manualDisconnectRef.current = false;
    clearRetryTimer();
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    connectingRef.current = true;
    setStatusSafe('connecting');

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!token) {
        throw new Error('ERR_UNAUTHORIZED');
      }
      const ticketRes = await fetchWithRetry(createApiUrl('/api/servers/stream/ticket').toString(), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!ticketRes.ok) {
        const body = await ticketRes.json().catch(() => null);
        throw new Error(extractApiErrorCode(body, 'ERR_CLIENT_API_FAILED'));
      }
      const { ticket } = (await ticketRes.json()) as { ticket: string };
      if (!mountedRef.current || manualDisconnectRef.current) {
        connectingRef.current = false;
        return;
      }

      const ws = new WebSocket(buildConsoleWsUrl(mode, serverId, ticket));
      wsRef.current = ws;

      ws.onopen = () => {
        if (!mountedRef.current) {
          ws.close();
        }
      };

      ws.onmessage = (event) => {
        if (!mountedRef.current) return;
        const msg = parseWsFrame(event.data);
        if (!msg) return;
        if (msg.event === 'auth success') {
          connectingRef.current = false;
          retryCountRef.current = 0;
          setStatusSafe('connected');
        } else if (msg.event === 'console output') {
          (msg.args || []).forEach((line) => appendLine(line));
        } else if (msg.event === 'status' && msg.args?.[0]) {
          const nextState = msg.args[0];
          const updated = statsRef.current ? { ...statsRef.current, currentState: nextState } : null;
          if (updated) {
            statsRef.current = updated;
            setStats(updated);
          }
        } else if (msg.event === 'stats' && msg.args?.[0]) {
          const next = applyWsStats(statsRef.current, msg.args[0]);
          if (next) {
            statsRef.current = next;
            setStats(next);
            setHistory((h) => appendStatsPoint(h, next));
          }
        } else if (msg.event === 'proxy error' && msg.args?.[0]) {
          const code = msg.args[0];
          onErrorRef.current?.(code);
          if (NON_RETRYABLE_ERRORS.has(code)) {
            manualDisconnectRef.current = true;
          }
        }
      };

      ws.onerror = () => {
        connectingRef.current = false;
        setStatusSafe('disconnected');
      };

      ws.onclose = () => {
        wsRef.current = null;
        connectingRef.current = false;
        setStatusSafe('disconnected');
        scheduleReconnect();
      };
    } catch (err) {
      connectingRef.current = false;
      setStatusSafe('disconnected');
      const code = err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED';
      if (NON_RETRYABLE_ERRORS.has(code)) {
        onErrorRef.current?.(code);
      } else {
        scheduleReconnect();
      }
    }
  }, [appendLine, clearRetryTimer, enabled, mode, scheduleReconnect, serverId, setStatusSafe]);

  openSocketRef.current = openSocket;

  const connectWs = useCallback(() => { retryCountRef.current = 0; manualDisconnectRef.current = false; void openSocket(); }, [openSocket]);
  useEffect(() => {
    mountedRef.current = true;
    if (!enabled) return () => { mountedRef.current = false; };
    void fetchStats();
    const timer = setInterval(() => { if (wsStatusRef.current !== 'connected') void fetchStats(); }, HTTP_POLL_INTERVAL_MS);
    const tryImmediateReconnect = () => {
      if (manualDisconnectRef.current || !mountedRef.current || !enabled) return;
      if (document.visibilityState === 'visible' && wsStatusRef.current === 'disconnected' && !connectingRef.current) {
        retryCountRef.current = 0;
        clearRetryTimer();
        void openSocketRef.current();
      }
    };
    window.addEventListener('online', tryImmediateReconnect);
    document.addEventListener('visibilitychange', tryImmediateReconnect);
    return () => {
      mountedRef.current = false;
      clearInterval(timer);
      window.removeEventListener('online', tryImmediateReconnect);
      document.removeEventListener('visibilitychange', tryImmediateReconnect);
      disconnectWs(true);
    };
  }, [clearRetryTimer, disconnectWs, enabled, fetchStats]);

  const sendPower = useCallback(async (signal: PowerSignal) => {
    setSendingPower(signal);
    try {
      await serverManageRequest(mode, serverId, '/power', {
        method: 'POST',
        body: JSON.stringify({ signal }),
      });
      await fetchStats();
      return true;
    } catch (err) {
      if (err instanceof Error) onErrorRef.current?.(err.message);
      return false;
    } finally {
      if (mountedRef.current) setSendingPower(null);
    }
  }, [fetchStats, mode, serverId]);

  const sendCommand = useCallback(async (command: string) => {
    const clean = command.trim();
    if (!clean) return false;
    setSendingCommand(true);
    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && wsStatusRef.current === 'connected') {
        wsRef.current.send(JSON.stringify({ event: 'send command', args: [clean] }));
      } else {
        await serverManageRequest(mode, serverId, '/command', {
          method: 'POST',
          body: JSON.stringify({ command: clean }),
        });
      }
      appendLine(`> ${clean}`);
      return true;
    } catch (err) {
      if (err instanceof Error) onErrorRef.current?.(err.message);
      return false;
    } finally {
      if (mountedRef.current) setSendingCommand(false);
    }
  }, [appendLine, mode, serverId]);

  const clearLines = useCallback(() => setLines([]), []);

  return {
    stats,
    history,
    lines,
    wsStatus,
    sendingPower,
    sendingCommand,
    fetchStats,
    connectWs,
    disconnectWs,
    sendPower,
    sendCommand,
    clearLines,
  };
}
