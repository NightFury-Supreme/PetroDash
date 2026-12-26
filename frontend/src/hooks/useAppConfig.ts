'use client';

import { useState, useEffect, useCallback, useSyncExternalStore } from 'react';
import {
  DEFAULT_CONFIG,
  fetchAppConfig,
  getConfigLoadError,
  hydratePersistedAppConfig,
  subscribeAppConfig,
  type AppConfig,
} from '@/utils/configCache';

const getAppConfigSnapshot = (): AppConfig => hydratePersistedAppConfig() ?? DEFAULT_CONFIG;
const getAppConfigServerSnapshot = (): AppConfig => DEFAULT_CONFIG;
const getAppConfigLoadedSnapshot = (): boolean => hydratePersistedAppConfig() !== null;
const getAppConfigLoadedServerSnapshot = (): boolean => false;

export function useAppConfig() {
  const config = useSyncExternalStore(subscribeAppConfig, getAppConfigSnapshot, getAppConfigServerSnapshot);
  const loaded = useSyncExternalStore(subscribeAppConfig, getAppConfigLoadedSnapshot, getAppConfigLoadedServerSnapshot);
  const [error, setError] = useState<string | null>(null);
  const loading = !loaded && !error;

  const loadConfig = useCallback(async (force = false) => {
    await fetchAppConfig(force);
    setError(getConfigLoadError());
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAppConfig(() => {
      if (active) setError(null);
    });

    void fetchAppConfig(false).then(() => {
      if (active) setError(getConfigLoadError());
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => {
      void loadConfig(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [error, loadConfig]);

  return { config, loading, error, reload: () => loadConfig(true) };
}
