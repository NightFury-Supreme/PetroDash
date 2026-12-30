'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';

const TAB_CHANGE_EVENT = 'pd:tab-change';

function subscribeTabUrl(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('popstate', onStoreChange);
  window.addEventListener(TAB_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener('popstate', onStoreChange);
    window.removeEventListener(TAB_CHANGE_EVENT, onStoreChange);
  };
}

function getSearchSnapshot(): string {
  return typeof window === 'undefined' ? '' : window.location.search;
}

function getServerSearchSnapshot(): string {
  return '';
}

export function setUrlTabParam(paramName: string, value: string): void {
  if (typeof window === 'undefined') return;
  const nextUrl = new URL(window.location.href);
  if (nextUrl.searchParams.get(paramName) === value) return;
  nextUrl.searchParams.set(paramName, value);
  window.history.replaceState(window.history.state, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
  window.dispatchEvent(new Event(TAB_CHANGE_EVENT));
}

export function notifyTabUrlChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(TAB_CHANGE_EVENT));
}

export function useTabQueryParam<T extends string>(
  validTabs: readonly T[],
  defaultTab: T,
  paramName = 'tab'
): [T, (nextTab: T) => void] {
  const search = useSyncExternalStore(subscribeTabUrl, getSearchSnapshot, getServerSearchSnapshot);

  const lookup = useMemo(() => {
    const map = new Map<string, T>();
    for (const tab of validTabs) {
      map.set(tab.toLowerCase(), tab);
    }
    return map;
  }, [validTabs]);

  const activeTab = useMemo<T>(() => {
    if (!search) return defaultTab;
    const raw = new URLSearchParams(search).get(paramName);
    if (!raw) return defaultTab;
    return lookup.get(raw.trim().toLowerCase()) ?? defaultTab;
  }, [search, paramName, lookup, defaultTab]);

  const setTab = useCallback(
    (nextTab: T) => {
      if (!lookup.has(nextTab.toLowerCase())) return;
      const canonical = lookup.get(nextTab.toLowerCase()) as T;
      setUrlTabParam(paramName, canonical);
    },
    [lookup, paramName]
  );

  return [activeTab, setTab];
}
