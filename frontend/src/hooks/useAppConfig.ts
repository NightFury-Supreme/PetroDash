'use client';

import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import {
  DEFAULT_CONFIG,
  fetchAppConfig,
  getCachedAppConfigIfLoaded,
  getCachedAppConfigInMemory,
  getConfigLoadError,
  shouldFetchAppConfig,
  subscribeAppConfig,
} from '@/utils/configCache';
import { useInitialAppConfig } from '@/components/config/AppConfigProvider';

const MAX_CONFIG_RETRIES = 5;
const BASE_RETRY_MS = 2000;
const MAX_RETRY_MS = 30000;

function computeRetryDelay(attempt: number): number {
  const cap = Math.min(MAX_RETRY_MS, BASE_RETRY_MS * 2 ** attempt);
  return Math.max(500, Math.floor(Math.random() * cap));
}

export function useAppConfig() {
  const initialConfig = useInitialAppConfig();
  const fallbackConfig = initialConfig ?? DEFAULT_CONFIG;

  const config = useSyncExternalStore(
    subscribeAppConfig,
    () => (initialConfig !== null ? getCachedAppConfigInMemory() : getCachedAppConfigIfLoaded()) ?? fallbackConfig,
    () => fallbackConfig
  );
  const loaded = useSyncExternalStore(
    subscribeAppConfig,
    () => initialConfig !== null || getCachedAppConfigIfLoaded() !== null,
    () => initialConfig !== null
  );

  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const retryCountRef = useRef(0);
  const loading = !loaded && !error;

  const loadConfig = useCallback(async (force = false) => {
    if (force) {
      retryCountRef.current = 0;
      setRetryTick(0);
    }
    await fetchAppConfig(force);
    const nextError = getConfigLoadError();
    if (!nextError) {
      retryCountRef.current = 0;
      setRetryTick(0);
    }
    setError(nextError);
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAppConfig(() => {
      if (active) {
        retryCountRef.current = 0;
        setRetryTick(0);
        setError(null);
      }
    });

    if (!shouldFetchAppConfig(initialConfig !== null)) {
      return () => {
        active = false;
        unsubscribe();
      };
    }

    void fetchAppConfig(false).then(() => {
      if (!active) return;
      const nextError = getConfigLoadError();
      if (!nextError) {
        retryCountRef.current = 0;
        setRetryTick(0);
      }
      setError(nextError);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [initialConfig]);

  useEffect(() => {
    if (!error || retryCountRef.current >= MAX_CONFIG_RETRIES) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    const schedule = () => {
      if (!active || timer !== null || retryCountRef.current >= MAX_CONFIG_RETRIES) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const delay = computeRetryDelay(retryCountRef.current);
      timer = setTimeout(() => {
        timer = null;
        if (!active) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        retryCountRef.current += 1;
        void fetchAppConfig(true).then(() => {
          if (!active) return;
          const nextError = getConfigLoadError();
          if (!nextError) {
            retryCountRef.current = 0;
            setRetryTick(0);
            setError(null);
            return;
          }
          setError(nextError);
          if (retryCountRef.current < MAX_CONFIG_RETRIES) {
            setRetryTick((prev) => prev + 1);
          }
        });
      }, delay);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        schedule();
      } else if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    schedule();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      if (timer !== null) clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [error, retryTick]);

  return { config, loading, error, reload: () => loadConfig(true) };
}
