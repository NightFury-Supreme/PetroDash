'use client';

import { useState, useEffect, useCallback, useSyncExternalStore } from 'react';
import { DEFAULT_BILLING_CONFIG, type BillingConfig, type BillingMode } from '@/utils/billing';
import {
  clearConfigCache,
  fetchAppConfig,
  getCachedAppConfigIfLoaded,
  getCachedAppConfigInMemory,
  getConfigLoadError,
  invalidateConfigCacheFreshness,
  shouldFetchAppConfig,
  subscribeAppConfig,
} from '@/utils/configCache';
import { useInitialAppConfig } from '@/components/config/AppConfigProvider';

const MODE_STORAGE_KEY = 'ui_pricing_mode';
const modeListeners = new Set<() => void>();

function notifyModeListeners() {
  modeListeners.forEach((listener) => listener());
}

function subscribeBillingMode(listener: () => void) {
  modeListeners.add(listener);
  const unsubApp = subscribeAppConfig(() => listener());
  return () => {
    modeListeners.delete(listener);
    unsubApp();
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
  const cached = getCachedAppConfigIfLoaded();
  if (cached?.billing?.mode) return cached.billing.mode;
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
  clearConfigCache();
  notifyModeListeners();
}

export async function fetchBillingConfig(force = false): Promise<BillingConfig> {
  if (force) {
    invalidateConfigCacheFreshness();
  }
  const appCfg = await fetchAppConfig(force);
  const err = getConfigLoadError();
  if (err && !getCachedAppConfigIfLoaded()) {
    throw new Error(err);
  }
  notifyModeListeners();
  return appCfg.billing;
}

export function useBillingConfig() {
  const initialConfig = useInitialAppConfig();
  const fallbackBilling = initialConfig?.billing ?? DEFAULT_BILLING_CONFIG;

  const config = useSyncExternalStore(
    subscribeAppConfig,
    () => (initialConfig !== null ? getCachedAppConfigInMemory() : getCachedAppConfigIfLoaded())?.billing ?? fallbackBilling,
    () => fallbackBilling
  );
  const loaded = useSyncExternalStore(
    subscribeAppConfig,
    () => initialConfig !== null || getCachedAppConfigIfLoaded() !== null,
    () => initialConfig !== null
  );
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async (force = false) => {
    setError(null);
    try {
      await fetchBillingConfig(force);
      setError(getConfigLoadError());
    } catch (err) {
      const code = err instanceof Error ? err.message : 'ERR_CONFIG_LOAD_FAILED';
      setError(code);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const onConfigChange = () => {
      if (active) setError(null);
      notifyModeListeners();
    };
    const unsubscribe = subscribeAppConfig(onConfigChange);

    if (shouldFetchAppConfig(initialConfig !== null)) {
      void fetchBillingConfig(false)
        .then(() => {
          if (active) setError(getConfigLoadError());
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'ERR_CONFIG_LOAD_FAILED');
        });
    }

    const onUpdate = () => {
      invalidateConfigCacheFreshness();
      void reload(true);
    };
    window.addEventListener('billing:update', onUpdate);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('billing:update', onUpdate);
    };
  }, [initialConfig, reload]);

  return {
    config,
    isHourly: config.mode === 'hourly',
    loaded,
    error,
    reload,
  };
}
