import { fetchWithRetry } from './fetchWithRetry';
import { registerClientCache } from './clientCaches';
import {
  DEFAULT_CONFIG,
  normalizeConfigPayload,
  type AppConfig,
  type AuthConfig,
  type BrandingConfig,
  type BrandingInfo,
  type EarnConfig,
  type LocalizationConfig,
  type PaymentGatewaysConfig,
  type RawConfigPayload,
} from './configTypes';

export {
  DEFAULT_CONFIG,
  normalizeConfigPayload,
  type AppConfig,
  type AuthConfig,
  type BrandingConfig,
  type BrandingInfo,
  type EarnConfig,
  type LocalizationConfig,
  type PaymentGatewaysConfig,
  type RawConfigPayload,
};

const CONFIG_STORAGE_KEY = 'petrodash_app_config';
const BILLING_MODE_STORAGE_KEY = 'ui_pricing_mode';
const CONFIG_TTL_MS = 5 * 60 * 1000;

interface PersistedAppConfig {
  config: AppConfig;
  savedAt: number;
}

function loadPersistedConfig(): { config: AppConfig; savedAt: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAppConfig> | null;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.savedAt === 'number' &&
      Date.now() - parsed.savedAt < CONFIG_TTL_MS &&
      parsed.config &&
      parsed.config.branding &&
      parsed.config.ads &&
      parsed.config.auth
    ) {
      return {
        config: normalizeConfigPayload(parsed.config as RawConfigPayload),
        savedAt: parsed.savedAt,
      };
    }
    sessionStorage.removeItem(CONFIG_STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to read persisted app config:', err);
  }
  return null;
}

function persistConfig(cfg: AppConfig): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: PersistedAppConfig = { config: cfg, savedAt: Date.now() };
    sessionStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(payload));
    window.localStorage.setItem(BILLING_MODE_STORAGE_KEY, cfg.billing.mode);
  } catch (err) {
    console.warn('Failed to persist app config:', err);
  }
}

let cachedConfig: AppConfig | null = null;
let cachedConfigAt = 0;
let hydratedFromStorage = false;
let configInvalidated = false;
let lastFetchError: string | null = null;
let inFlightPromise: Promise<AppConfig> | null = null;
const subscribers = new Set<(config: AppConfig) => void>();

function ensureHydratedFromStorage(): void {
  if (hydratedFromStorage || typeof window === 'undefined') return;
  hydratedFromStorage = true;
  if (!cachedConfig) {
    const persisted = loadPersistedConfig();
    if (persisted) {
      cachedConfig = persisted.config;
      cachedConfigAt = persisted.savedAt;
    }
  }
}

function notifySubscribers(cfg: AppConfig): void {
  subscribers.forEach((cb) => cb(cfg));
}

export function clearConfigCache(): void {
  cachedConfig = null;
  cachedConfigAt = 0;
  hydratedFromStorage = false;
  configInvalidated = true;
  lastFetchError = null;
  inFlightPromise = null;
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem(CONFIG_STORAGE_KEY);
      window.localStorage.removeItem(BILLING_MODE_STORAGE_KEY);
    } catch (err) {
      console.warn('Failed to clear persisted app config:', err);
    }
  }
}

registerClientCache(clearConfigCache);

export function invalidateConfigCacheFreshness(): void {
  cachedConfigAt = 0;
  configInvalidated = true;
}

export function isConfigInvalidated(): boolean {
  return configInvalidated;
}

export function seedAppConfig(config: AppConfig): void {
  const normalized = normalizeConfigPayload(config as RawConfigPayload);
  cachedConfig = normalized;
  cachedConfigAt = Date.now();
  hydratedFromStorage = true;
  configInvalidated = false;
  lastFetchError = null;
  persistConfig(normalized);
  notifySubscribers(normalized);
}

export function isConfigLoaded(): boolean {
  return cachedConfig !== null;
}

export function isConfigFresh(): boolean {
  return cachedConfig !== null && Date.now() - cachedConfigAt < CONFIG_TTL_MS;
}

export function getConfigLoadError(): string | null {
  return lastFetchError;
}

export function getCachedAppConfigIfLoaded(): AppConfig | null {
  ensureHydratedFromStorage();
  return cachedConfig;
}

export function getCachedAppConfigInMemory(): AppConfig | null {
  return cachedConfig;
}

export function shouldFetchAppConfig(hasInitialConfig: boolean): boolean {
  if (isConfigFresh()) return false;
  if (!hasInitialConfig) return true;
  return configInvalidated || cachedConfig !== null;
}

export function getCachedAppConfigSync(): AppConfig {
  return cachedConfig || DEFAULT_CONFIG;
}

export function hydratePersistedAppConfig(): AppConfig | null {
  ensureHydratedFromStorage();
  return cachedConfig;
}

export function subscribeAppConfig(cb: (config: AppConfig) => void): () => void {
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
  };
}

export function getCachedBrandingSync(): BrandingInfo {
  const cfg = getCachedAppConfigSync();
  return {
    siteName: cfg.branding.siteName,
    siteIcon: cfg.branding.siteIcon,
    currency: cfg.localization.currency,
    earnEnabled: cfg.earn.enabled,
    emailVerification: cfg.auth.emailVerification,
  };
}

export function subscribeBranding(cb: (info: BrandingInfo) => void): () => void {
  return subscribeAppConfig((cfg) => {
    cb({
      siteName: cfg.branding.siteName,
      siteIcon: cfg.branding.siteIcon,
      currency: cfg.localization.currency,
      earnEnabled: cfg.earn.enabled,
      emailVerification: cfg.auth.emailVerification,
    });
  });
}

export async function fetchBrandingData(force = false): Promise<BrandingInfo> {
  const cfg = await fetchAppConfig(force);
  return {
    siteName: cfg.branding.siteName,
    siteIcon: cfg.branding.siteIcon,
    currency: cfg.localization.currency,
    earnEnabled: cfg.earn.enabled,
    emailVerification: cfg.auth.emailVerification,
  };
}

export async function fetchAppConfig(force = false): Promise<AppConfig> {
  ensureHydratedFromStorage();
  if (!force && isConfigFresh() && cachedConfig) {
    return cachedConfig;
  }

  if (!force && inFlightPromise) {
    return inFlightPromise;
  }

  const requestRef: { current?: Promise<AppConfig> } = {};
  const request = (async () => {
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE || '';
      const res = await fetchWithRetry(`${base}/api/config`, {
        cache: force ? 'no-store' : 'default',
        noDedup: force,
      }, 2, 500);
      if (!res.ok) {
        lastFetchError = `HTTP_${res.status}`;
        return cachedConfig || DEFAULT_CONFIG;
      }
      const data = (await res.json().catch((parseErr) => {
        console.warn('Failed to parse app config response:', parseErr);
        return null;
      })) as RawConfigPayload | null;
      if (!data || typeof data !== 'object') {
        lastFetchError = 'INVALID_CONFIG';
        return cachedConfig || DEFAULT_CONFIG;
      }
      lastFetchError = null;
      cachedConfig = normalizeConfigPayload(data);
      cachedConfigAt = Date.now();
      hydratedFromStorage = true;
      configInvalidated = false;
      persistConfig(cachedConfig);
      notifySubscribers(cachedConfig);
      return cachedConfig;
    } catch (err) {
      lastFetchError = err instanceof Error ? err.message : 'ERR_CONFIG_FETCH';
      console.warn('Failed to fetch app config:', err);
      return cachedConfig || DEFAULT_CONFIG;
    } finally {
      if (inFlightPromise === requestRef.current) {
        inFlightPromise = null;
      }
    }
  })();

  requestRef.current = request;
  inFlightPromise = request;
  return request;
}
