"use client";

import { useState, useCallback, useEffect, useRef } from 'react';
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { extractApiErrorCode } from "@/utils/api/parseApiError";
import { registerClientCache } from "@/utils/clientCaches";
import { fetchAppConfig } from "@/utils/configCache";
import { invalidateCheckoutCurrencyCache } from "@/hooks/useCheckoutCurrency";
import { useToast } from "@/components/ui/ToastProvider";
import { useTranslations } from 'next-intl';

export type AdminSettingsTab =
  | 'brand'
  | 'localization'
  | 'auth'
  | 'email'
  | 'resources'
  | 'referrals'
  | 'adsense'
  | 'paypal'
  | 'razorpay'
  | 'billing'
  | 'legal';

const memoryCaches: Partial<Record<AdminSettingsTab, unknown>> = {};
const inFlightPromises: Partial<Record<AdminSettingsTab, Promise<unknown> | null>> = {};

registerClientCache(() => {
  (Object.keys(memoryCaches) as AdminSettingsTab[]).forEach((k) => {
    delete memoryCaches[k];
  });
  (Object.keys(inFlightPromises) as AdminSettingsTab[]).forEach((k) => {
    delete inFlightPromises[k];
  });
});

export function useAdminTabSettings<T extends object>(tab: AdminSettingsTab, defaultValues: T) {
  const isMountedRef = useRef<boolean>(true);
  const [formData, setFormData] = useState<T>(() => (memoryCaches[tab] as T) || defaultValues);
  const [loading, setLoading] = useState<boolean>(() => !memoryCaches[tab]);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const { showSuccess, showError } = useToast();
  const tSettings = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');

  const requestTab = useCallback(async (): Promise<
    { kind: 'no-token' } | { kind: 'ok'; data: Partial<T> } | { kind: 'error'; message: string }
  > => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) {
      return { kind: 'no-token' };
    }

    if (!inFlightPromises[tab]) {
      inFlightPromises[tab] = (async () => {
        const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/settings/${tab}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache'
          }
        });

        if (!res.ok) {
          const errorData = await res.json().catch((parseErr) => {
            console.warn('Failed to parse settings load error:', parseErr);
            return null;
          });
          throw new Error(extractApiErrorCode(errorData, 'ERR_SETTINGS_LOAD_FAILED'));
        }

        const data = await res.json();
        memoryCaches[tab] = data;
        return data;
      })().finally(() => {
        inFlightPromises[tab] = null;
      });
    }

    try {
      const data = await inFlightPromises[tab]!;
      return { kind: 'ok', data: data as Partial<T> };
    } catch (e: unknown) {
      return { kind: 'error', message: e instanceof Error ? e.message : 'ERR_SETTINGS_LOAD_FAILED' };
    }
  }, [tab]);

  const applyTabResult = useCallback((result: { kind: 'no-token' } | { kind: 'ok'; data: Partial<T> } | { kind: 'error'; message: string }) => {
    if (!isMountedRef.current) return;
    if (result.kind === 'ok') {
      setFormData(prev => ({ ...prev, ...result.data }));
      setError(null);
    } else if (result.kind === 'error') {
      setError(result.message);
    }
    setLoading(false);
  }, []);

  const load = useCallback(async (force = false) => {
    if (!force && memoryCaches[tab]) {
      if (isMountedRef.current) {
        setFormData(memoryCaches[tab] as T);
        setLoading(false);
      }
      return;
    }
    if (!memoryCaches[tab] && isMountedRef.current) {
      setLoading(true);
    }
    if (isMountedRef.current) {
      setError(null);
    }
    const result = await requestTab();
    applyTabResult(result);
  }, [tab, requestTab, applyTabResult]);

  const updateFormData = useCallback((path: string, value: unknown) => {
    setFormData(prev => {
      const keys = path.split('.');
      if (keys.some(k => k === '__proto__' || k === 'constructor' || k === 'prototype')) return prev;
      const cloned = JSON.parse(JSON.stringify(prev || {}));
      let cur: Record<string, unknown> = cloned;
      for (let i = 0; i < keys.length - 1; i++) {
        const k = keys[i];
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return prev;
        if (!cur[k] || typeof cur[k] !== 'object' || Array.isArray(cur[k])) cur[k] = {};
        cur = cur[k] as Record<string, unknown>;
      }
      const finalKey = keys[keys.length - 1];
      if (finalKey !== '__proto__' && finalKey !== 'constructor' && finalKey !== 'prototype') {
        cur[finalKey] = value;
      }
      return cloned as T;
    });
  }, []);

  const saveSection = useCallback(async (patch: object, successMsg?: string) => {
    setSaving(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!token) throw new Error('ERR_UNAUTHORIZED');

      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/settings/${tab}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(patch)
      });

      if (!res.ok) {
        const errorData = await res.json().catch((parseErr) => {
          console.warn('Failed to parse settings save error:', parseErr);
          return null;
        });
        throw new Error(extractApiErrorCode(errorData, 'ERR_SETTINGS_SAVE_FAILED'));
      }

      const data = await res.json();
      setFormData(prev => {
        const merged = { ...prev, ...data };
        memoryCaches[tab] = merged;
        return merged;
      });

      if (tab === 'brand' || tab === 'localization' || tab === 'auth' || tab === 'adsense' || tab === 'paypal' || tab === 'razorpay') {
        fetchAppConfig(true).catch((err) => {
          console.error('Failed to refresh app config:', err);
        });
      }
      if (tab === 'localization' || tab === 'paypal' || tab === 'razorpay') {
        invalidateCheckoutCurrencyCache();
      }

      if (successMsg) {
        showSuccess(successMsg);
      }
      return data;
    } catch (error: unknown) {
      const errCode = error instanceof Error ? error.message : "ERR_SETTINGS_SAVE_FAILED";
      const msg = tErrorBackend.has(errCode)
        ? tErrorBackend(errCode)
        : tSettings.has(errCode)
          ? tSettings(errCode)
          : (errCode || tCommon('error'));
      showError(msg);
      throw error;
    } finally {
      setSaving(false);
    }
  }, [tab, showSuccess, showError, tErrorBackend, tSettings, tCommon]);

  useEffect(() => {
    isMountedRef.current = true;
    if (memoryCaches[tab]) return;
    void requestTab().then(applyTabResult).catch((err) => {
      console.error('Failed to load settings tab:', err);
    });
    return () => {
      isMountedRef.current = false;
    };
  }, [tab, requestTab, applyTabResult]);

  return {
    formData,
    loading,
    saving,
    error,
    updateFormData,
    saveSection,
    reload: load
  };
}
