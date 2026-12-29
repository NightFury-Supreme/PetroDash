import { fetchWithRetry } from './fetchWithRetry';
import type { AdSenseSettings } from '@/components/ads/adTypes';

export interface BrandingConfig {
  siteName: string;
  siteIcon: string;
}

export interface LocalizationConfig {
  currency: string;
  timezone?: string;
}

export interface AuthConfig {
  emailLogin: boolean;
  emailVerification: boolean;
  discord: {
    enabled: boolean;
  };
  google: {
    enabled: boolean;
  };
}

export interface EarnConfig {
  enabled: boolean;
}

export interface PaymentGatewaysConfig {
  paypal: { enabled: boolean };
  razorpay: { enabled: boolean; sandbox?: boolean; keyId: string };
}

export interface AppConfig {
  branding: BrandingConfig;
  localization: LocalizationConfig;
  auth: AuthConfig;
  ads: AdSenseSettings;
  earn: EarnConfig;
  payments: PaymentGatewaysConfig;
}

export interface BrandingInfo {
  siteName: string;
  siteIcon: string;
  currency: string;
  earnEnabled: boolean;
  emailVerification: boolean;
}

export const DEFAULT_CONFIG: AppConfig = {
  branding: {
    siteName: 'PteroDash',
    siteIcon: '',
  },
  localization: {
    currency: 'USD',
    timezone: '',
  },
  auth: {
    emailLogin: true,
    emailVerification: false,
    discord: { enabled: false },
    google: { enabled: false },
  },
  ads: {
    enabled: false,
    publisherId: '',
    adSlots: { header: '', sidebar: '', footer: '', content: '', mobile: '' },
    adTypes: { display: true, text: true, link: true, inFeed: false, inArticle: false, matchedContent: false },
  },
  earn: {
    enabled: false,
  },
  payments: {
    paypal: { enabled: false },
    razorpay: { enabled: false, sandbox: false, keyId: '' },
  },
};

const CONFIG_STORAGE_KEY = 'petrodash_app_config';
const CONFIG_TTL_MS = 5 * 60 * 1000;

interface PersistedAppConfig {
  config: AppConfig;
  savedAt: number;
}

function loadPersistedConfig(): AppConfig | null {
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
      return normalizeConfigPayload(parsed.config as Record<string, any>);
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
  } catch (err) {
    console.warn('Failed to persist app config:', err);
  }
}

let cachedConfig: AppConfig | null = null;
let cachedConfigAt = 0;
let hydratedFromStorage = false;
let lastFetchError: string | null = null;
let inFlightPromise: Promise<AppConfig> | null = null;
const subscribers = new Set<(config: AppConfig) => void>();

function ensureHydratedFromStorage(): void {
  if (hydratedFromStorage || typeof window === 'undefined') return;
  hydratedFromStorage = true;
  if (!cachedConfig) {
    const persisted = loadPersistedConfig();
    if (persisted) {
      cachedConfig = persisted;
      cachedConfigAt = Date.now();
    }
  }
}

export function isConfigLoaded(): boolean {
  return cachedConfig !== null;
}

export function getConfigLoadError(): string | null {
  return lastFetchError;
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

function normalizeConfigPayload(data: Record<string, any>): AppConfig {
  return {
    branding: {
      siteName: data.branding?.siteName || 'PteroDash',
      siteIcon: data.branding?.siteIcon || '',
    },
    localization: {
      currency: data.localization?.currency || 'USD',
      timezone: data.localization?.timezone || '',
    },
    auth: {
      emailLogin: data.auth?.emailLogin ?? true,
      emailVerification: data.auth?.emailVerification ?? false,
      discord: { enabled: Boolean(data.auth?.discord?.enabled) },
      google: { enabled: Boolean(data.auth?.google?.enabled) },
    },
    ads: data.ads || DEFAULT_CONFIG.ads,
    earn: {
      enabled: Boolean(data.earn?.enabled),
    },
    payments: {
      paypal: { enabled: Boolean(data.payments?.paypal?.enabled) },
      razorpay: {
        enabled: Boolean(data.payments?.razorpay?.enabled),
        sandbox: Boolean(data.payments?.razorpay?.sandbox),
        keyId: String(data.payments?.razorpay?.keyId || ''),
      },
    },
  };
}

export async function fetchAppConfig(force = false): Promise<AppConfig> {
  ensureHydratedFromStorage();
  const isFresh = cachedConfig !== null && Date.now() - cachedConfigAt < CONFIG_TTL_MS;
  if (!force && isFresh && cachedConfig) {
    return cachedConfig;
  }

  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE || '';
      const res = await fetchWithRetry(`${base}/api/config`, { cache: 'no-store' }, 2, 500);
      if (!res.ok) {
        lastFetchError = `HTTP_${res.status}`;
        return cachedConfig || DEFAULT_CONFIG;
      }
      const data = await res.json().catch(() => null);
      if (!data || typeof data !== 'object') {
        lastFetchError = 'INVALID_CONFIG';
        return cachedConfig || DEFAULT_CONFIG;
      }
      lastFetchError = null;
      cachedConfig = normalizeConfigPayload(data as Record<string, any>);
      cachedConfigAt = Date.now();
      persistConfig(cachedConfig);
      subscribers.forEach((cb) => cb(cachedConfig!));
      return cachedConfig;
    } catch (err) {
      lastFetchError = err instanceof Error ? err.message : 'ERR_CONFIG_FETCH';
      console.warn('Failed to fetch app config:', err);
      return cachedConfig || DEFAULT_CONFIG;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}
