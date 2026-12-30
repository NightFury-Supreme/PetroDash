'use client';

import React, { createContext, useContext, useEffect, useRef } from 'react';
import { getCachedAppConfigInMemory, seedAppConfig, type AppConfig } from '@/utils/configCache';

const InitialAppConfigContext = createContext<AppConfig | null>(null);

export function useInitialAppConfig(): AppConfig | null {
  return useContext(InitialAppConfigContext);
}

export function AppConfigProvider({
  initialConfig,
  children,
}: {
  initialConfig: AppConfig | null;
  children: React.ReactNode;
}) {
  const seededRef = useRef(false);

  useEffect(() => {
    if (!initialConfig || seededRef.current || getCachedAppConfigInMemory() !== null) return;
    seededRef.current = true;
    seedAppConfig(initialConfig);
  }, [initialConfig]);

  return (
    <InitialAppConfigContext.Provider value={initialConfig}>
      {children}
    </InitialAppConfigContext.Provider>
  );
}
