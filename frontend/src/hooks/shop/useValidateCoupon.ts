'use client';

import { useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useToast } from '@/components/ui/ToastProvider';

export function useValidateCoupon(planId?: string, billingCycle?: string) {
  const t = useTranslations('Shop');
  const tBackend = useTranslations('BackendErrors');
  const { showError, showSuccess } = useToast();
  const [couponCode, setCouponCode] = useState('');
  const [validating, setValidating] = useState(false);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);

  const validateCoupon = useCallback(async (overrideCycle?: string) => {
    if (!couponCode) return;
    setValidating(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      const response = await fetchWithRetry(
        createApiUrl('/api/coupons/validate').toString(),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token || ''}`,
          },
          body: JSON.stringify({ code: couponCode, planId, billingCycle: overrideCycle || billingCycle || 'monthly' }),
        }
      );
      const data = (await response.json().catch((err) => {
        console.error('Failed to parse coupon response:', err);
        return {};
      })) as {
        discountAmount?: number;
        error?: unknown;
      };
      if (!response.ok) {
        const code = extractApiErrorCode(data, 'ERR_COUPON_INVALID');
        throw new Error(tBackend.has(code) ? tBackend(code) : t('invalidCoupon'));
      }

      setDiscountAmount(Number(data.discountAmount || 0));
      setAppliedCoupon(couponCode);
      showSuccess(t('couponAppliedSuccess'));
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : t('invalidCoupon');
      showError(msg);
      setDiscountAmount(0);
      setAppliedCoupon(null);
    } finally {
      setValidating(false);
    }
  }, [billingCycle, couponCode, planId, showError, showSuccess, t, tBackend]);

  const resetCoupon = useCallback(() => {
    setCouponCode('');
    setDiscountAmount(0);
    setAppliedCoupon(null);
  }, []);

  const clearAppliedDiscount = useCallback(() => {
    setDiscountAmount(0);
    setAppliedCoupon(null);
  }, []);

  return {
    couponCode,
    setCouponCode,
    validating,
    discountAmount,
    appliedCoupon,
    validateCoupon,
    resetCoupon,
    clearAppliedDiscount,
  };
}
