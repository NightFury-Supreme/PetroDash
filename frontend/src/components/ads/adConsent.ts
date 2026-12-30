'use client';

import { useSyncExternalStore } from 'react';

export type AdConsentChoice = 'accepted' | 'declined' | null;

const STORAGE_KEY = 'pd_ad_consent';
const CHANGE_EVENT = 'adconsent:change';
const OPEN_EVENT = 'adconsent:open';
const ONE_YEAR_SECONDS = 31536000;
let warnedStorageRead = false;

function readCookieConsent(): AdConsentChoice {
  if (typeof document === 'undefined') return null;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${STORAGE_KEY}=`)) continue;
    const val = trimmed.slice(STORAGE_KEY.length + 1);
    if (val === 'accepted' || val === 'declined') return val;
  }
  return null;
}

export function getAdConsent(): AdConsentChoice {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'accepted' || stored === 'declined') return stored;
  } catch (err) {
    if (!warnedStorageRead) {
      warnedStorageRead = true;
      console.warn('Failed to read ad consent preference:', err);
    }
  }
  return readCookieConsent();
}

export function setAdConsent(choice: 'accepted' | 'declined'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch (err) {
    console.warn('Failed to store ad consent preference:', err);
  }
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${STORAGE_KEY}=${choice}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax${secure}`;
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: choice }));
}

export function openAdPreferences(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

export function subscribeAdPreferencesOpen(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(OPEN_EVENT, cb);
  return () => window.removeEventListener(OPEN_EVENT, cb);
}

function subscribeAdConsent(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) cb();
  };
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function useAdConsent(): AdConsentChoice {
  return useSyncExternalStore(subscribeAdConsent, getAdConsent, () => null);
}
