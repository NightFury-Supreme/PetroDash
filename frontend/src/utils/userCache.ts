import { fetchWithRetry } from './fetchWithRetry';
import { extractApiErrorCode } from './api/parseApiError';
import { clearAllClientCaches, registerClientCache } from './clientCaches';

export interface UserResourceLimits {
  diskMb: number;
  memoryMb: number;
  cpuPercent: number;
  backups: number;
  databases: number;
  allocations: number;
  serverSlots: number;
}

export interface UserProfileData {
  id: string;
  email: string;
  username: string;
  firstName?: string;
  lastName?: string;
  role: string;
  coins: number;
  pterodactylUserId?: number | null;
  resources: UserResourceLimits;
  baseResources?: Record<string, number>;
  serverCount: number;
  hasPassword?: boolean;
  loginMethod: string;
  profilePicture?: string;
  oauthProviders?: Record<string, unknown>;
  emailVerified: boolean;
  tfaEnabled: boolean;
  hasActivePlans?: boolean;
}

export interface BanDetails {
  reason?: string;
  until?: string | null;
  username?: string;
}

export class AuthError extends Error {
  status: number;
  details?: BanDetails;

  constructor(message: string, status: number, details?: BanDetails) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
    this.details = details;
  }
}

let cachedUser: UserProfileData | null = null;
let lastFetchTimestamp = 0;
let rateLimitedUntil = 0;
let inFlightUserPromise: Promise<UserProfileData | null> | null = null;
const userSubscribers = new Set<(user: UserProfileData | null) => void>();

const CACHE_TTL_MS = 15000;

export function getCachedUserSync(): UserProfileData | null {
  return cachedUser;
}

export function invalidateUserCache(): void {
  cachedUser = null;
  lastFetchTimestamp = 0;
  rateLimitedUntil = 0;
  inFlightUserPromise = null;
  userSubscribers.forEach((cb) => cb(null));
}

registerClientCache(invalidateUserCache);

export function mutateCachedUser(
  updater: (prev: UserProfileData | null) => UserProfileData | null
): void {
  cachedUser = updater(cachedUser);
  lastFetchTimestamp = Date.now();
  userSubscribers.forEach((cb) => cb(cachedUser));
}

export function updateCachedUser(updates: Partial<UserProfileData>): void {
  mutateCachedUser((prev) => {
    if (!prev) return prev;
    return {
      ...prev,
      ...updates,
      resources: updates.resources ? { ...prev.resources, ...updates.resources } : prev.resources,
      baseResources: updates.baseResources ? { ...prev.baseResources, ...updates.baseResources } : prev.baseResources,
    };
  });
}

export function subscribeUser(cb: (user: UserProfileData | null) => void): () => void {
  userSubscribers.add(cb);
  return () => {
    userSubscribers.delete(cb);
  };
}

if (typeof window !== 'undefined') {
  window.addEventListener('coins:update', ((e: CustomEvent<{ coins: number }>) => {
    if (typeof e.detail?.coins === 'number') {
      updateCachedUser({ coins: e.detail.coins });
    }
  }) as EventListener);

  window.addEventListener('resources:update', ((e: CustomEvent<{ resources: UserResourceLimits; baseResources?: Record<string, number> }>) => {
    if (e.detail?.resources) {
      updateCachedUser({
        resources: e.detail.resources,
        baseResources: e.detail.baseResources,
      });
    }
  }) as EventListener);

  window.addEventListener('user:refresh', (() => {
    fetchCurrentUser({ force: true }).catch((err) => {
      if (!(err instanceof AuthError && (err.status === 401 || err.status === 403))) {
        console.warn('User refresh failed:', err);
      }
    });
  }) as EventListener);
}

export async function fetchCurrentUser(
  options: { force?: boolean; bypassRateLimit?: boolean } = {}
): Promise<UserProfileData | null> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  if (!token) {
    invalidateUserCache();
    return null;
  }

  const isFresh = cachedUser && Date.now() - lastFetchTimestamp < CACHE_TTL_MS;
  if (!options.force && isFresh) {
    return cachedUser;
  }

  if (!options.bypassRateLimit && Date.now() < rateLimitedUntil) {
    throw new AuthError('ERR_RATE_LIMIT', 429);
  }

  if (inFlightUserPromise) {
    return inFlightUserPromise;
  }

  inFlightUserPromise = (async () => {
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE || '';
      const res = await fetchWithRetry(`${base}/api/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        },
      });

      if (res.status === 403) {
        const d = (await res.json().catch(() => null)) as { details?: BanDetails } | null;
        const code = extractApiErrorCode(d, 'ERR_FORBIDDEN');
        if (code === 'ERR_ACCOUNT_BANNED') {
          const details: BanDetails = d?.details || {};
          try {
            sessionStorage.setItem('is_banned', 'true');
            sessionStorage.setItem('ban_reason', details.reason || '');
            if (details.until) sessionStorage.setItem('ban_until', String(details.until));
            else sessionStorage.removeItem('ban_until');
            if (details.username) sessionStorage.setItem('ban_username', details.username);
          } catch (err) {
            console.warn('Failed to persist ban details:', err);
          }
          clearAllClientCaches();
          throw new AuthError('ERR_ACCOUNT_BANNED', 403, details);
        }
        throw new AuthError(code, 403);
      }

      if (res.status === 401) {
        try {
          localStorage.removeItem('auth_token');
        } catch (err) {
          console.warn('Failed to remove expired auth token:', err);
        }
        clearAllClientCaches();
        throw new AuthError('ERR_UNAUTHORIZED', 401);
      }

      if (res.status === 429) {
        const retryAfterSec = Number.parseInt(res.headers.get('Retry-After') || '', 10);
        const waitMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(60000, retryAfterSec * 1000)
          : 5000;
        rateLimitedUntil = Date.now() + waitMs;
        const d = await res.json().catch(() => null);
        throw new AuthError(extractApiErrorCode(d, 'ERR_RATE_LIMIT'), 429);
      }

      if (!res.ok) {
        const d = await res.json().catch(() => null);
        throw new AuthError(extractApiErrorCode(d, 'ERR_USER_NOT_FOUND'), res.status);
      }

      rateLimitedUntil = 0;
      const data = (await res.json()) as UserProfileData;
      cachedUser = data;
      lastFetchTimestamp = Date.now();
      userSubscribers.forEach((cb) => cb(cachedUser));
      return data;
    } finally {
      inFlightUserPromise = null;
    }
  })();

  return inFlightUserPromise;
}
