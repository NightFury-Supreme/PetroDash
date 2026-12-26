'use client';

import { useState, useEffect, useCallback, useSyncExternalStore } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { registerClientCache } from '@/utils/clientCaches';
import { DEFAULT_BILLING_CONFIG, normalizeBillingMode, type BillingConfig, type BillingMode } from '@/utils/billing';

let cachedBillingConfig: BillingConfig | null = null;
let cachedAt = 0;
let inFlight: Promise<BillingConfig> | null = null;
const TTL_MS = 30000;
const MODE_STORAGE_KEY = 'ui_pricing_mode';
const modeListeners = new Set<() => void>();

function notifyModeListeners() {
  modeListeners.forEach((listener) => listener());
}

function subscribeBillingMode(listener: () => void) {
  modeListeners.add(listener);
  return () => {
    modeListeners.delete(listener);
  };
}

function persistBillingMode(mode: BillingMode | null) {
  if (typeof window === 'undefined') return;
  try {
    if (mode === 'hourly') {
      window.localStorage.setItem(MODE_STORAGE_KEY, 'hourly');
    } else if (mode === 'classic') {
      window.localStorage.setItem(MODE_STORAGE_KEY, 'classic');
    } else {
      window.localStorage.removeItem(MODE_STORAGE_KEY);
    }
  } catch (err) {
    console.warn('Failed to persist billing mode cache:', err);
  }
  notifyModeListeners();
}

export function readCachedBillingMode(): BillingMode | null {
  if (cachedBillingConfig?.mode) return cachedBillingConfig.mode;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MODE_STORAGE_KEY);
    return raw === 'hourly' || raw === 'classic' ? raw : null;
  } catch (err) {
    console.warn('Failed to read billing mode cache:', err);
    return null;
  }
}

export function useCachedBillingMode(): BillingMode | null {
  return useSyncExternalStore(subscribeBillingMode, readCachedBillingMode, () => null);
}

export function setCachedBillingMode(mode: BillingMode) {
  persistBillingMode(mode);
}

export function clearBillingConfigCache() {
  cachedBillingConfig = null;
  cachedAt = 0;
  inFlight = null;
  persistBillingMode(null);
}

registerClientCache(clearBillingConfigCache);

export async function fetchBillingConfig(force = false): Promise<BillingConfig> {
  if (!force && cachedBillingConfig && Date.now() - cachedAt < TTL_MS) {
    return cachedBillingConfig;
  }
  if (!force && inFlight) return inFlight;

  const requestRef: { current?: Promise<BillingConfig> } = {};
  const request = (async () => {
    try {
      const res = await fetchWithRetry(createApiUrl('/api/config').toString());
      if (!res.ok) {
        const errData = await res.json().catch((err) => {
          console.error('Failed to parse billing config error response:', err);
          return null;
        });
        if (cachedBillingConfig) return cachedBillingConfig;
        throw new Error(extractApiErrorCode(errData, 'ERR_CONFIG_LOAD_FAILED'));
      }
      const data = await res.json();
      const b = data?.billing;
      const currency = (data?.localization?.currency || 'USD').toUpperCase();
      const resolved: BillingConfig = b?.mode
        ? {
            mode: normalizeBillingMode(b.mode),
            currency,
            ratesPerHour: { ...DEFAULT_BILLING_CONFIG.ratesPerHour, ...(b.ratesPerHour || {}) },
            limits: { ...DEFAULT_BILLING_CONFIG.limits, ...(b.limits || {}) },
            topUp: { ...DEFAULT_BILLING_CONFIG.topUp, ...(b.topUp || {}) },
            plans: { ...DEFAULT_BILLING_CONFIG.plans, ...(b.plans || {}) },
            renewal: { ...DEFAULT_BILLING_CONFIG.renewal, ...(b.renewal || {}) },
          }
        : { ...DEFAULT_BILLING_CONFIG, currency };
      cachedBillingConfig = resolved;
      cachedAt = Date.now();
      persistBillingMode(resolved.mode);
      return resolved;
    } catch (err) {
      if (cachedBillingConfig) {
        console.error('Failed to refresh billing config, using cached copy:', err);
        return cachedBillingConfig;
      }
      throw err instanceof Error ? err : new Error('ERR_CONFIG_LOAD_FAILED');
    } finally {
      if (inFlight === requestRef.current) inFlight = null;
    }
  })();

  requestRef.current = request;
  inFlight = request;
  return request;
}

export function useBillingConfig() {
  const [config, setConfig] = useState<BillingConfig>(() => cachedBillingConfig || DEFAULT_BILLING_CONFIG);
  const [loaded, setLoaded] = useState<boolean>(Boolean(cachedBillingConfig));
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async (force = false) => {
    setError(null);
    try {
      const next = await fetchBillingConfig(force);
      setConfig(next);
      setLoaded(true);
    } catch (err) {
      const code = err instanceof Error ? err.message : 'ERR_CONFIG_LOAD_FAILED';
      setError(code);
      if (!cachedBillingConfig) {
        setLoaded(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchBillingConfig(false)
      .then((next) => {
        if (!active) return;
        setConfig(next);
        setLoaded(true);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        const code = err instanceof Error ? err.message : 'ERR_CONFIG_LOAD_FAILED';
        setError(code);
        if (!cachedBillingConfig) {
          setLoaded(false);
        }
      });
    const onUpdate = () => {
      clearBillingConfigCache();
      void reload(true);
    };
    window.addEventListener('billing:update', onUpdate);
    return () => {
      active = false;
      window.removeEventListener('billing:update', onUpdate);
    };
  }, [reload]);

  return {
    config,
    isHourly: config.mode === 'hourly',
    loaded,
    error,
    reload,
  };
}
