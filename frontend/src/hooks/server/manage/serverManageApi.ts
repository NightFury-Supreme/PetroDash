import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorMessage } from '@/utils/api/parseApiError';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import type { ServerManageMode } from './types';

export interface ServerStatusDetails {
  serverId?: string;
  name?: string;
  status?: string;
  eggName?: string | null;
  locationName?: string | null;
  suspended?: boolean;
  suspensionReason?: string | null;
  suspendedUntil?: string | null;
  queuePosition?: number;
  queueTotal?: number;
  renewal?: import('@/utils/billing').ServerRenewalInfo;
}

export class ServerManageError extends Error {
  code: string;
  details: ServerStatusDetails | null;

  constructor(code: string, details: ServerStatusDetails | null = null) {
    super(code);
    this.name = 'ServerManageError';
    this.code = code;
    this.details = details;
  }
}

function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('auth_token');
}

function buildServerBasePath(mode: ServerManageMode, serverId: string): `/api/${string}` {
  const safeId = encodeURIComponent(serverId);
  return mode === 'admin' ? `/api/admin/servers/${safeId}` : `/api/servers/${safeId}`;
}

export async function serverManageRequest<T>(
  mode: ServerManageMode,
  serverId: string,
  subPath: string,
  init: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  if (!token) {
    throw new Error('ERR_UNAUTHORIZED');
  }
  const url = createApiUrl(`${buildServerBasePath(mode, serverId)}${subPath}`);
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetchWithRetry(url.toString(), {
    ...init,
    headers,
    cache: 'no-store',
  });

  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch (err) {
      console.warn('Failed to parse server manage error response:', err);
      payload = null;
    }
    const code = extractApiErrorMessage(payload, 'ERR_CLIENT_API_FAILED');
    const rawDetails = payload && typeof payload === 'object' ? (payload as { details?: unknown }).details : null;
    const details = rawDetails && typeof rawDetails === 'object' ? (rawDetails as ServerStatusDetails) : null;
    throw new ServerManageError(code, details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export interface UploadProgressInfo {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  bytesPerSec: number;
}

export class ServerUploadError extends Error {
  code: string;
  maxUploadBytes: number | null;

  constructor(code: string, message: string, maxUploadBytes: number | null = null) {
    super(message);
    this.code = code;
    this.maxUploadBytes = maxUploadBytes;
  }
}

export function uploadServerFile(
  mode: ServerManageMode,
  serverId: string,
  directory: string,
  file: File,
  onProgress?: (progress: UploadProgressInfo) => void,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const token = getAuthToken();
    if (!token) {
      reject(new ServerUploadError('ERR_UNAUTHORIZED', 'ERR_UNAUTHORIZED'));
      return;
    }
    if (signal?.aborted) {
      reject(new ServerUploadError('ERR_UPLOAD_CANCELLED', 'ERR_UPLOAD_CANCELLED'));
      return;
    }
    const target = createApiUrl(`${buildServerBasePath(mode, serverId)}/files/upload`);
    const formData = new FormData();
    formData.append('directory', directory);
    formData.append('file', file);

    const xhr = new XMLHttpRequest();
    let lastTime = Date.now();
    let lastLoaded = 0;
    let smoothedSpeed = 0;

    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', handleAbort);
    };

    const handleAbort = () => {
      xhr.abort();
    };

    if (signal) signal.addEventListener('abort', handleAbort, { once: true });

    xhr.open('POST', target.toString(), true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !onProgress || event.total <= 0) return;
      const now = Date.now();
      const dtSec = Math.max((now - lastTime) / 1000, 0.05);
      const ratio = Math.min(1, Math.max(0, event.loaded / event.total));
      const fileTotalBytes = Math.max(0, file.size);
      const fileLoadedBytes = Math.min(fileTotalBytes, Math.round(ratio * fileTotalBytes));
      const deltaBytes = Math.max(event.loaded - lastLoaded, 0);
      const instantSpeed = deltaBytes / dtSec;
      smoothedSpeed = smoothedSpeed === 0 ? instantSpeed : smoothedSpeed * 0.65 + instantSpeed * 0.35;
      lastTime = now;
      lastLoaded = event.loaded;
      onProgress({
        loadedBytes: fileLoadedBytes,
        totalBytes: fileTotalBytes,
        percent: Math.min(100, Math.round(ratio * 100)),
        bytesPerSec: Math.round(smoothedSpeed),
      });
    };
    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }
      let payload: unknown = null;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch (err) {
        console.warn('Failed to parse upload error response:', err);
        payload = null;
      }
      const details =
        payload && typeof payload === 'object'
          ? (payload as { details?: { maxUploadBytes?: unknown } }).details
          : undefined;
      const maxBytes =
        typeof details?.maxUploadBytes === 'number' && Number.isFinite(details.maxUploadBytes)
          ? details.maxUploadBytes
          : null;
      const code = extractApiErrorMessage(payload, 'ERR_CLIENT_API_FAILED');
      reject(new ServerUploadError(code, code, maxBytes));
    };
    xhr.onabort = () => {
      cleanup();
      reject(new ServerUploadError('ERR_UPLOAD_CANCELLED', 'ERR_UPLOAD_CANCELLED'));
    };
    xhr.onerror = () => {
      cleanup();
      reject(new ServerUploadError('ERR_PANEL_UNREACHABLE', 'ERR_PANEL_UNREACHABLE'));
    };
    xhr.send(formData);
  });
}
