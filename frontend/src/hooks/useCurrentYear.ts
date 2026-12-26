'use client';

import { useSyncExternalStore } from 'react';

const subscribeNoop = () => () => {};
const getClientYear = () => new Date().getFullYear();
const getServerYear = () => 2026;

export function useCurrentYear(): number {
  return useSyncExternalStore(subscribeNoop, getClientYear, getServerYear);
}
