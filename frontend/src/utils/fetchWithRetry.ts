import { extractApiErrorCode } from './api/parseApiError';
import { clearAllClientCaches } from './clientCaches';

export interface FetchWithRetryInit extends RequestInit {
  timeoutMs?: number;
  retryNonIdempotent?: boolean;
}

const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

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

function createCombinedSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal | null
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    try {
      controller.abort(new Error('ERR_SERVER_TIMEOUT'));
    } catch {
      controller.abort();
    }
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
  const skipDedup = method !== 'GET' || init?.cache === 'no-store' || Boolean(init?.signal);
  const cacheKey = !skipDedup ? `${String(input)}_${serializeHeaders(init?.headers)}` : null;

  if (cacheKey && typeof window !== 'undefined') {
    const win = window as unknown as { __fetchDedup?: Map<string, Promise<Response>> };
    win.__fetchDedup = win.__fetchDedup || new Map();
    if (win.__fetchDedup.has(cacheKey)) {
      const res = await win.__fetchDedup.get(cacheKey)!;
      return res.clone();
    }
  }

  const doFetch = async () => {
    let lastError: unknown = null;
    const timeoutLimit = init?.timeoutMs || 15000;
    const requestInit: RequestInit = { ...init };
    delete (requestInit as FetchWithRetryInit).timeoutMs;
    delete (requestInit as FetchWithRetryInit).retryNonIdempotent;

    for (let attempt = 0; attempt <= maxAttempts; attempt++) {
      const { signal, cleanup } = createCombinedSignal(timeoutLimit, init?.signal);
      try {
        const res = await fetch(input, { ...requestInit, signal });

        if (res.status === 403 && typeof window !== 'undefined') {
          const clone = res.clone();
          const body = await clone.json().catch(() => null);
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

        if (res.status >= 500 && res.status < 600 && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, backoffMs * (attempt + 1)));
          continue;
        }
        return res;
      } catch (e: unknown) {
        if (init?.signal?.aborted) {
          throw e;
        }
        lastError = e;
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, backoffMs * (attempt + 1)));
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

  if (!cacheKey) return doFetch();

  const promise = doFetch();
  if (typeof window !== 'undefined') {
    const win = window as unknown as { __fetchDedup?: Map<string, Promise<Response>> };
    win.__fetchDedup = win.__fetchDedup || new Map();
    win.__fetchDedup.set(cacheKey, promise);
  }

  try {
    const res = await promise;
    setTimeout(() => {
      if (typeof window !== 'undefined') {
        const win = window as unknown as { __fetchDedup?: Map<string, Promise<Response>> };
        win.__fetchDedup?.delete(cacheKey);
      }
    }, 500);
    return res.clone();
  } catch (e) {
    if (typeof window !== 'undefined') {
      const win = window as unknown as { __fetchDedup?: Map<string, Promise<Response>> };
      win.__fetchDedup?.delete(cacheKey);
    }
    throw e;
  }
}
