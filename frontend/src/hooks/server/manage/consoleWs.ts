import { createApiUrl } from '@/utils/api/createApiUrl';
import type { ServerManageMode, ServerRuntimeStats } from './types';

export const MAX_CONSOLE_LINES = 500;
export const RETRY_DELAYS_MS = [2000, 5000, 10000, 20000, 30000];
export const HTTP_POLL_INTERVAL_MS = 10000;
export const MAX_HISTORY_POINTS = 60;

export interface ServerStatsPoint {
  time: string;
  ts: number;
  cpu: number;
  memoryMb: number;
  diskMb: number;
  rxBytes: number;
  txBytes: number;
  rxRateKb: number;
  txRateKb: number;
}

export function appendStatsPoint(
  prev: ServerStatsPoint[],
  stats: ServerRuntimeStats,
  locale?: string
): ServerStatsPoint[] {
  const now = Date.now();
  const res = stats.resources;
  const last = prev[prev.length - 1];
  if (last && now - last.ts < 500) {
    return prev;
  }
  let rxRateKb = 0;
  let txRateKb = 0;
  if (last && now > last.ts) {
    const dtSec = (now - last.ts) / 1000;
    const rxDiff = res.networkRxBytes >= last.rxBytes ? res.networkRxBytes - last.rxBytes : 0;
    const txDiff = res.networkTxBytes >= last.txBytes ? res.networkTxBytes - last.txBytes : 0;
    rxRateKb = Number((rxDiff / 1024 / dtSec).toFixed(2));
    txRateKb = Number((txDiff / 1024 / dtSec).toFixed(2));
  }
  const timeLabel = new Intl.DateTimeFormat(locale || undefined, {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(now);
  const point: ServerStatsPoint = {
    time: timeLabel,
    ts: now,
    cpu: Number(res.cpuAbsolute.toFixed(2)),
    memoryMb: Number((res.memoryBytes / (1024 * 1024)).toFixed(2)),
    diskMb: Number((res.diskBytes / (1024 * 1024)).toFixed(2)),
    rxBytes: res.networkRxBytes,
    txBytes: res.networkTxBytes,
    rxRateKb,
    txRateKb,
  };
  const next = [...prev, point];
  return next.length > MAX_HISTORY_POINTS ? next.slice(next.length - MAX_HISTORY_POINTS) : next;
}

export function buildConsoleWsUrl(
  mode: ServerManageMode,
  serverId: string,
  ticket: string
): string {
  const safeId = encodeURIComponent(serverId);
  const path: `/api/${string}` =
    mode === 'admin' ? `/api/admin/servers/${safeId}/ws` : `/api/servers/${safeId}/ws`;
  const wsBase = process.env.NEXT_PUBLIC_WS_BASE?.trim().replace(/\/+$/, '');
  let url: URL;
  if (wsBase && (/^(wss?|https?):\/\//i.test(wsBase) || wsBase.startsWith('/'))) {
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
      url = new URL(`${wsBase}${path}`, origin);
    } catch (err) {
      console.warn('Invalid NEXT_PUBLIC_WS_BASE, falling back to API base:', err);
      url = createApiUrl(path);
    }
  } else {
    url = createApiUrl(path);
  }
  url.protocol = url.protocol === 'https:' || url.protocol === 'wss:' ? 'wss:' : 'ws:';
  url.searchParams.set('ticket', ticket);
  return url.toString();
}

export const NON_RETRYABLE_ERRORS = new Set([
  'ERR_UNAUTHORIZED',
  'ERR_CLIENT_API_NOT_CONFIGURED',
  'ERR_CLIENT_API_UNAUTHORIZED',
  'ERR_SERVER_NOT_FOUND',
  'ERR_SERVER_SUSPENDED_ACTION',
  'ERR_SERVER_NOT_READY',
  'ERR_RATE_LIMIT',
  'ERR_PANEL_RATE_LIMITED',
]);

export interface ParsedWsEvent {
  event: string;
  args?: string[];
}

export function detachSocket(ws: WebSocket | null): void {
  if (!ws) return;
  ws.onopen = null;
  ws.onmessage = null;
  ws.onerror = null;
  ws.onclose = null;
  ws.close();
}

export function parseWsFrame(raw: unknown): ParsedWsEvent | null {
  try {
    const parsed = JSON.parse(String(raw)) as { event?: unknown; args?: unknown };
    if (typeof parsed?.event !== 'string' || !parsed.event) return null;
    return {
      event: parsed.event,
      args: Array.isArray(parsed.args) ? parsed.args.map((a) => String(a ?? '')) : undefined,
    };
  } catch (err) {
    console.warn('Failed to parse WebSocket frame:', err);
    return null;
  }
}

export function applyWsStats(
  prev: ServerRuntimeStats | null,
  rawJson: string,
  serverId: string = ''
): ServerRuntimeStats | null {
  try {
    const parsed = JSON.parse(rawJson) as {
      state?: string;
      memory_bytes?: number;
      cpu_absolute?: number;
      disk_bytes?: number;
      uptime?: number;
      network?: { rx_bytes?: number; tx_bytes?: number };
    };
    const base: ServerRuntimeStats = prev ?? {
      serverId,
      identifier: serverId,
      clientApiEnabled: true,
      currentState: parsed.state || 'offline',
      isSuspended: false,
      resources: {
        memoryBytes: 0,
        cpuAbsolute: 0,
        diskBytes: 0,
        networkRxBytes: 0,
        networkTxBytes: 0,
        uptimeMs: 0,
      },
      fetchedAt: new Date().toISOString(),
    };
    return {
      ...base,
      currentState: parsed.state || base.currentState,
      resources: {
        memoryBytes: Number(parsed.memory_bytes || 0),
        cpuAbsolute: Number(parsed.cpu_absolute || 0),
        diskBytes: Number(parsed.disk_bytes || 0),
        networkRxBytes: Number(parsed.network?.rx_bytes || 0),
        networkTxBytes: Number(parsed.network?.tx_bytes || 0),
        uptimeMs: Number(parsed.uptime || 0),
      },
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.warn('Failed to parse WebSocket stats payload:', err);
    return prev;
  }
}
