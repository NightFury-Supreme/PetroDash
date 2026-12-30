'use client';

import { useState, useCallback } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { fetchCurrentUser } from '@/utils/userCache';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { getSafeHttpUrl } from '@/utils/safeUrl';
import { useToast } from '@/components/ui/ToastProvider';
import { useLocale, useTranslations } from 'next-intl';
import { formatCoins } from '@/utils/billing';
import { openRazorpayCheckout } from '@/utils/razorpay';
import { usePaymentGateways, type PaymentGatewayId } from '@/hooks/usePaymentGateways';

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
  const locale = useLocale();
  const { singleGateway, razorpayKeyId } = usePaymentGateways();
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

  const startTopUp = useCallback(async (amount: number, couponCode?: string | null, gateway?: PaymentGatewayId | null, currency?: string | null) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    const resolvedGateway: PaymentGatewayId = gateway || singleGateway || 'paypal';
    setSubmitting(true);
    let createdRazorpayOrderId = '';
    try {
      const payload: { topUpAmount: number; couponCode?: string; currency?: string } = { topUpAmount: amount };
      if (couponCode && couponCode.trim()) payload.couponCode = couponCode.trim();
      if (currency && currency.trim()) payload.currency = currency.trim().toUpperCase();

      if (resolvedGateway === 'razorpay') {
        const orderRes = await fetchWithRetry(createApiUrl('/api/razorpay/create-order').toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(payload),
        });
        const orderData = await orderRes.json().catch((err) => {
          console.error('Failed to parse Razorpay order response:', err);
          return {};
        });
        if (!orderRes.ok) {
          const code = extractApiErrorCode(orderData, 'ERR_RAZORPAY_ORDER_CREATION');
          showError(tBackend.has(code) ? tBackend(code) : code);
          return;
        }
        if (!orderData.id || typeof orderData.amount !== 'number' || !orderData.currency) {
          showError('ERR_RAZORPAY_ORDER_CREATION');
          return;
        }

        createdRazorpayOrderId = orderData.id;
        const checkoutResponse = await openRazorpayCheckout({
          key: orderData.keyId || razorpayKeyId,
          orderId: orderData.id,
          amount: Number(orderData.amount),
          currency: orderData.currency,
          name: orderData.name || 'PteroDash',
          description: tShop('creditTopUp.title'),
          onPaymentFailed: (msg) => showError(tBackend.has(msg) ? tBackend(msg) : msg),
        });

        const verifyRes = await fetchWithRetry(createApiUrl('/api/razorpay/verify-payment').toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            razorpay_order_id: checkoutResponse.razorpay_order_id,
            razorpay_payment_id: checkoutResponse.razorpay_payment_id,
            razorpay_signature: checkoutResponse.razorpay_signature,
          }),
        });
        const verifyData = await verifyRes.json().catch((err) => {
          console.error('Failed to parse Razorpay verify response:', err);
          return {};
        });
        if (!verifyRes.ok) {
          const code = extractApiErrorCode(verifyData, 'ERR_RAZORPAY_ORDER_CAPTURE');
          showError(tBackend.has(code) ? tBackend(code) : code);
          return;
        }

        await fetchCurrentUser({ force: true });
        window.dispatchEvent(new CustomEvent('billing:update'));
        window.dispatchEvent(new CustomEvent('resources:update'));
        window.dispatchEvent(new CustomEvent('servers:update'));
        showSuccess(tShop('creditTopUp.addedSuccess', { balance: formatCoins(Number(verifyData?.user?.coins ?? 0), locale) }));
        return;
      }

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
      if (err instanceof Error && err.message === 'ERR_RAZORPAY_DISMISSED') {
        if (createdRazorpayOrderId) {
          void fetchWithRetry(createApiUrl('/api/razorpay/cancel-order').toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ orderId: createdRazorpayOrderId }),
          }).catch((cancelErr) => {
            console.warn('Failed to cancel dismissed Razorpay order:', cancelErr);
          });
        }
        return;
      }
      console.error('Failed to start credit top-up:', err);
      const raw = err instanceof Error ? err.message : '';
      const code = raw && tBackend.has(raw) ? raw : (resolvedGateway === 'razorpay' ? 'ERR_RAZORPAY_GATEWAY' : 'ERR_PAYPAL_GATEWAY');
      showError(tBackend.has(code) ? tBackend(code) : code);
    } finally {
      setSubmitting(false);
    }
  }, [showError, showSuccess, tBackend, tShop, locale, singleGateway, razorpayKeyId]);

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
    showSuccess(tShop('creditTopUp.addedSuccess', { balance: formatCoins(Number(data?.user?.coins ?? 0), locale) }));
    return true;
  }, [showError, showSuccess, tBackend, tShop, locale]);

  return { submitting, validateCoupon, startTopUp, captureOrder };
}
