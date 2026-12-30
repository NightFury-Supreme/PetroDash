import { extractApiErrorCode } from './api/parseApiError';
import { clearAllClientCaches } from './clientCaches';

export interface FetchWithRetryInit extends RequestInit {
  timeoutMs?: number;
  retryNonIdempotent?: boolean;
  noDedup?: boolean;
}

const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const MAX_RETRY_AFTER_MS = 30000;
const MAX_AUTO_RETRY_AFTER_MS = 10000;

function serializeHeaders(headers?: HeadersInit): string {
  if (!headers) return '';
  if (headers instanceof Headers) {
    const pairs: [string, string][] = [];
    headers.forEach((value, key) => {
      pairs.push([key.toLowerCase(), value]);
    });
    pairs.sort((a, b) => a[0].localeCompare(b[0]));
    return JSON.stringify(pairs);
  }
  if (Array.isArray(headers)) {
    const pairs = headers.map(([k, v]) => [k.toLowerCase(), v] as [string, string]);
    pairs.sort((a, b) => a[0].localeCompare(b[0]));
    return JSON.stringify(pairs);
  }
  const pairs = Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)] as [string, string]);
  pairs.sort((a, b) => a[0].localeCompare(b[0]));
  return JSON.stringify(pairs);
}

function parseRetryAfterMs(res: Response): number | null {
  const raw = res.headers.get('Retry-After')?.trim();
  if (!raw) return null;
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const sec = Number(raw);
    if (!Number.isFinite(sec)) return null;
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, Math.round(sec * 1000)));
  }
  const parsedDate = Date.parse(raw);
  if (Number.isFinite(parsedDate)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, parsedDate - Date.now()));
  }
  return null;
}

function computeFullJitterDelay(backoffMs: number, attempt: number): number {
  const cap = Math.min(10000, backoffMs * 2 ** attempt);
  return Math.max(100, Math.floor(Math.random() * Math.max(100, cap)));
}

function sleepWithAbort(delayMs: number, externalSignal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (externalSignal?.aborted) {
      reject(externalSignal.reason ?? new Error('Aborted'));
      return;
    }
    const timer = setTimeout(() => {
      externalSignal?.removeEventListener('abort', onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      clearTimeout(timer);
      reject(externalSignal?.reason ?? new Error('Aborted'));
    };
    externalSignal?.addEventListener('abort', onAbort, { once: true });
  });
}

function createCombinedSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal | null
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort(new Error('ERR_SERVER_TIMEOUT'));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timeout);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

export async function fetchWithRetry(
  input: RequestInfo | URL,
  init?: FetchWithRetryInit,
  retries: number = 2,
  backoffMs: number = 400
): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();
  const isIdempotent = IDEMPOTENT_METHODS.has(method);
  const canRetry = isIdempotent || Boolean(init?.retryNonIdempotent);
  const maxAttempts = canRetry ? retries : 0;
  const skipDedup =
    method !== 'GET' ||
    init?.cache === 'no-store' ||
    init?.cache === 'no-cache' ||
    init?.cache === 'reload' ||
    Boolean(init?.noDedup) ||
    Boolean(init?.signal);
  const cacheKey = !skipDedup ? `${String(input)}_${serializeHeaders(init?.headers)}` : null;

  if (cacheKey && typeof window !== 'undefined') {
    window.__fetchDedup = window.__fetchDedup || new Map();
    if (window.__fetchDedup.has(cacheKey)) {
      const res = await window.__fetchDedup.get(cacheKey)!.promise;
      return res.clone();
    }
  }

  const doFetch = async () => {
    let lastError: unknown = null;
    const timeoutLimit = init?.timeoutMs || 15000;
    const requestInit: RequestInit = { ...init };
    delete (requestInit as FetchWithRetryInit).timeoutMs;
    delete (requestInit as FetchWithRetryInit).retryNonIdempotent;
    delete (requestInit as FetchWithRetryInit).noDedup;

    for (let attempt = 0; attempt <= maxAttempts; attempt++) {
      const { signal, cleanup } = createCombinedSignal(timeoutLimit, init?.signal);
      try {
        const res = await fetch(input, { ...requestInit, signal });

        if (res.status === 403 && typeof window !== 'undefined') {
          const contentType = res.headers.get('content-type') || '';
          const body = contentType.includes('application/json')
            ? await res.clone().json().catch((parseErr) => {
                console.warn('Failed to parse 403 response body:', parseErr);
                return null;
              })
            : null;
          if (extractApiErrorCode(body, '') === 'ERR_ACCOUNT_BANNED') {
            const details = body && typeof body === 'object' ? (body as { details?: Record<string, unknown> }).details : undefined;
            try {
              sessionStorage.setItem('is_banned', 'true');
              if (details?.reason) sessionStorage.setItem('ban_reason', String(details.reason));
              if (details?.until) sessionStorage.setItem('ban_until', String(details.until));
              if (details?.username) sessionStorage.setItem('ban_username', String(details.username));
            } catch (err) {
              console.warn('Failed to persist ban state:', err);
            }
            window.dispatchEvent(new CustomEvent('account:banned', { detail: details }));
          }
        } else if (res.status === 401 && typeof window !== 'undefined') {
          const reqUrl = String(input);
          const isAuthFlow = reqUrl.includes('/api/auth/login') || reqUrl.includes('/api/auth/register') || reqUrl.includes('/api/auth/2fa') || reqUrl.includes('/api/auth/oauth') || reqUrl.includes('/api/oauth');
          if (!isAuthFlow && localStorage.getItem('auth_token')) {
            try {
              localStorage.removeItem('auth_token');
            } catch (err) {
              console.warn('Failed to remove auth token:', err);
            }
            clearAllClientCaches();
          }
        }

        if (attempt < maxAttempts) {
          if (res.status === 429) {
            const retryAfterMs = parseRetryAfterMs(res);
            if (retryAfterMs !== null && retryAfterMs <= MAX_AUTO_RETRY_AFTER_MS) {
              await sleepWithAbort(retryAfterMs + Math.floor(Math.random() * 250), init?.signal);
              continue;
            }
          } else if (res.status === 503) {
            const retryAfterMs = parseRetryAfterMs(res);
            if (retryAfterMs === null) {
              await sleepWithAbort(computeFullJitterDelay(backoffMs, attempt), init?.signal);
              continue;
            }
            if (retryAfterMs <= MAX_AUTO_RETRY_AFTER_MS) {
              await sleepWithAbort(retryAfterMs + Math.floor(Math.random() * 250), init?.signal);
              continue;
            }
          } else if (res.status >= 500 && res.status < 600) {
            await sleepWithAbort(computeFullJitterDelay(backoffMs, attempt), init?.signal);
            continue;
          }
        }
        return res;
      } catch (e: unknown) {
        if (init?.signal?.aborted) {
          throw e;
        }
        lastError = e;
        if (attempt < maxAttempts) {
          await sleepWithAbort(computeFullJitterDelay(backoffMs, attempt), init?.signal);
          continue;
        }
        const errObj = e as { name?: string; message?: string };
        if (errObj?.name === 'AbortError' || errObj?.message?.toLowerCase().includes('aborted')) {
          const timeoutErr = new Error('ERR_SERVER_TIMEOUT');
          timeoutErr.name = 'AbortError';
          throw timeoutErr;
        }
        throw e;
      } finally {
        cleanup();
      }
    }
    throw (lastError as Error) || new Error('ERR_NETWORK');
  };

  if (!cacheKey) {
    const res = await doFetch();
    if (!isIdempotent && res.ok && typeof window !== 'undefined') {
      window.__fetchDedup?.clear();
    }
    return res;
  }

  const promise = doFetch();
  const entry = { promise };
  if (typeof window !== 'undefined') {
    window.__fetchDedup = window.__fetchDedup || new Map();
    window.__fetchDedup.set(cacheKey, entry);
  }

  try {
    const res = await promise;
    return res.clone();
  } finally {
    if (typeof window !== 'undefined' && window.__fetchDedup?.get(cacheKey) === entry) {
      window.__fetchDedup.delete(cacheKey);
    }
  }
}
