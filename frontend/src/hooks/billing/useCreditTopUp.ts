'use client';

import { useState, useCallback } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { fetchCurrentUser } from '@/utils/userCache';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { getSafeHttpUrl } from '@/utils/safeUrl';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';
import { formatCoins } from '@/utils/billing';

export interface ValidatedTopUpCoupon {
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  originalPrice: number;
  discountAmount: number;
  finalPrice: number;
}

export function useCreditTopUp() {
  const { showError, showSuccess } = useToast();
  const tBackend = useTranslations('BackendErrors');
  const tShop = useTranslations('Shop');
  const [submitting, setSubmitting] = useState(false);

  const validateCoupon = useCallback(async (code: string, amount: number): Promise<ValidatedTopUpCoupon> => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    const res = await fetchWithRetry(createApiUrl('/api/coupons/validate').toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token || ''}` },
      body: JSON.stringify({ code: code.trim(), topUpAmount: amount }),
    });
    const data = await res.json().catch((err) => {
      console.error('Failed to parse coupon validation response:', err);
      return {};
    });
    if (!res.ok || !data?.valid) {
      const codeKey = extractApiErrorCode(data, 'ERR_COUPON_INVALID');
      throw new Error(tBackend.has(codeKey) ? tBackend(codeKey) : codeKey);
    }
    return {
      code: data.coupon.code,
      type: data.coupon.type,
      value: Number(data.coupon.value || 0),
      originalPrice: Number(data.originalPrice || amount),
      discountAmount: Number(data.discountAmount || 0),
      finalPrice: Number(data.finalPrice || amount),
    };
  }, [tBackend]);

  const startTopUp = useCallback(async (amount: number, couponCode?: string | null) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    setSubmitting(true);
    try {
      const payload: { topUpAmount: number; couponCode?: string } = { topUpAmount: amount };
      if (couponCode && couponCode.trim()) payload.couponCode = couponCode.trim();
      const res = await fetchWithRetry(createApiUrl('/api/paypal/create-order').toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch((err) => {
        console.error('Failed to parse PayPal order response:', err);
        return {};
      });
      if (!res.ok) {
        const code = extractApiErrorCode(data, 'ERR_PAYPAL_ORDER_CREATION');
        showError(tBackend.has(code) ? tBackend(code) : code);
        return;
      }
      const rawApproveLink = Array.isArray(data?.links)
        ? data.links.find((l: { rel?: string; href?: string }) => l.rel === 'approve')?.href
        : null;
      const safeApproveLink = getSafeHttpUrl(rawApproveLink, false);
      if (!safeApproveLink) {
        showError('ERR_PAYPAL_GATEWAY');
        return;
      }
      window.location.assign(safeApproveLink);
    } catch (err) {
      console.error('Failed to start credit top-up:', err);
      showError('ERR_PAYPAL_ORDER_CREATION');
    } finally {
      setSubmitting(false);
    }
  }, [showError, tBackend]);

  const captureOrder = useCallback(async (orderId: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return false;
    const res = await fetchWithRetry(createApiUrl('/api/paypal/capture-order').toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderId }),
    });
    const data = await res.json().catch((err) => {
      console.error('Failed to parse PayPal capture response:', err);
      return {};
    });
    if (!res.ok) {
      const code = extractApiErrorCode(data, 'ERR_PAYPAL_ORDER_CAPTURE');
      showError(tBackend.has(code) ? tBackend(code) : code);
      return false;
    }
    await fetchCurrentUser({ force: true });
    window.dispatchEvent(new CustomEvent('billing:update'));
    window.dispatchEvent(new CustomEvent('resources:update'));
    window.dispatchEvent(new CustomEvent('servers:update'));
    showSuccess(tShop('creditTopUp.addedSuccess', { balance: formatCoins(Number(data?.user?.coins ?? 0)) }));
    return true;
  }, [showError, showSuccess, tBackend, tShop]);

  return { submitting, validateCoupon, startTopUp, captureOrder };
}
