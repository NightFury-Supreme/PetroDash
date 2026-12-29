'use client';

import { useState, useCallback, useEffect } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';

export interface UserSubscriptionItem {
  id: string;
  provider: 'paypal' | 'razorpay';
  providerSubscriptionId: string;
  billingCycle: string;
  status: 'incomplete' | 'trialing' | 'active' | 'past_due' | 'paused' | 'canceled' | 'expired';
  amount: number;
  currency: string;
  firstCycleAmount?: number | null;
  couponCode?: string | null;
  discountAmount?: number;
  baseAmount?: number | null;
  baseCurrency?: string | null;
  exchangeRate?: number | null;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  cycleCount: number;
  cancelAtPeriodEnd: boolean;
  canceledAt?: string | null;
  pausedAt?: string | null;
  lastPaymentId?: string | null;
  plan?: {
    id: string;
    name: string;
    pricePerMonth?: number;
  } | null;
  createdAt?: string;
}

export function useSubscriptions(enabled = true) {
  const [items, setItems] = useState<UserSubscriptionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!enabled) return;
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetchWithRetry(createApiUrl('/api/subscriptions').toString(), {
        headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache' },
      });
      if (res.ok) {
        const data = (await res.json()) as UserSubscriptionItem[];
        setItems(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to load subscriptions:', err);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void load();
    });
    const onRefresh = () => void load();
    window.addEventListener('user:refresh', onRefresh);
    return () => {
      active = false;
      window.removeEventListener('user:refresh', onRefresh);
    };
  }, [load]);

  const mutate = useCallback(async (id: string, action: 'pause' | 'resume' | 'cancel'): Promise<{ ok: boolean; errorCode?: string }> => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return { ok: false, errorCode: 'ERR_UNAUTHORIZED' };
    setActingId(id);
    try {
      const res = await fetchWithRetry(createApiUrl(`/api/subscriptions/${encodeURIComponent(id)}/${action}`).toString(), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, errorCode: extractApiErrorCode(data, 'ERR_SUBSCRIPTION_ACTION_FAILED') };
      }
      await load();
      window.dispatchEvent(new Event('user:refresh'));
      return { ok: true };
    } catch (err) {
      console.error(`Subscription ${action} failed:`, err);
      return { ok: false, errorCode: 'ERR_SUBSCRIPTION_ACTION_FAILED' };
    } finally {
      setActingId(null);
    }
  }, [load]);

  return { subscriptions: items, loading, actingId, reload: load, mutate };
}
