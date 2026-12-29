'use client';

import { useState, useEffect, useRef } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/routing';
import { useSearchParams } from 'next/navigation';
import { updateCachedUser, fetchCurrentUser, type UserResourceLimits } from '@/utils/userCache';

const ALREADY_CAPTURED_CODES = new Set([
  'ORDER_ALREADY_CAPTURED',
  'ERR_ORDER_ALREADY_CAPTURED',
  'ERR_PAYPAL_ORDER_ALREADY_CAPTURED',
]);

async function lookupPaymentIdByOrder(token: string, orderId: string): Promise<string | null> {
  try {
    const res = await fetchWithRetry(createApiUrl('/api/payments/mine?paginate=true&page=1&pageSize=20').toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as { data?: Array<{ id?: string; providerOrderId?: string }> } | Array<{ id?: string; providerOrderId?: string }>;
    const list = Array.isArray(payload) ? payload : (payload?.data || []);
    const match = list.find((p) => p.providerOrderId === orderId && typeof p.id === 'string');
    return match?.id || null;
  } catch (err) {
    console.warn('Failed to resolve invoice payment ID:', err);
    return null;
  }
}

export function usePayPalCapture() {
  const t = useTranslations('Shop');
  const tBackend = useTranslations('BackendErrors');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showError } = useToast();
  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [paymentId, setPaymentId] = useState<string | null>(() => searchParams.get('paymentId') || null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasCaptured = useRef(false);

  useEffect(() => {
    if (hasCaptured.current) return;
    hasCaptured.current = true;

    const handlePaymentSuccess = async () => {
      const paypalSubId = searchParams.get('subscription_id');
      const rzpSubId = searchParams.get('subscriptionId');
      const orderId = searchParams.get('token') || searchParams.get('orderId');
      const queryPaymentId = searchParams.get('paymentId');
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        if (!token) {
          router.push('/login');
          return;
        }

        if (rzpSubId && rzpSubId.startsWith('sub_')) {
          void fetchCurrentUser({ force: true }).catch((err) => {
            console.error('Failed to refresh user after subscription:', err);
          });
          window.dispatchEvent(new Event('user:refresh'));
          if (queryPaymentId) setPaymentId(queryPaymentId);
          setSuccess(true);
          return;
        }

        if (paypalSubId && /^I-[A-Z0-9]{6,40}$/i.test(paypalSubId)) {
          const confirmRes = await fetchWithRetry(createApiUrl('/api/subscriptions/confirm').toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ provider: 'paypal', subscriptionId: paypalSubId }),
          });
          const confirmData = (await confirmRes.json().catch(() => ({}))) as { paymentId?: string | null; error?: unknown };
          if (!confirmRes.ok) {
            throw new Error(extractApiErrorCode(confirmData, 'ERR_SUBSCRIPTION_CONFIRM_FAILED'));
          }
          if (confirmData.paymentId) setPaymentId(confirmData.paymentId);
          void fetchCurrentUser({ force: true }).catch((err) => {
            console.error('Failed to refresh user after PayPal subscription:', err);
          });
          window.dispatchEvent(new Event('user:refresh'));
          setSuccess(true);
          return;
        }

        if (!orderId) {
          throw new Error('ERR_PAYPAL_ORDER_MISSING');
        }

        const isRazorpayOrder =
          searchParams.get('gateway') === 'razorpay' || orderId.startsWith('order_');

        if (isRazorpayOrder || orderId.startsWith('FREE-')) {
          void fetchCurrentUser({ force: true }).catch((err) => {
            console.error('Failed to refresh user after completed order:', err);
          });
          window.dispatchEvent(new Event('user:refresh'));
          if (queryPaymentId) {
            setPaymentId(queryPaymentId);
          } else {
            const resolvedId = await lookupPaymentIdByOrder(token, orderId);
            if (resolvedId) setPaymentId(resolvedId);
          }
          setSuccess(true);
          return;
        }

        const response = await fetchWithRetry(createApiUrl('/api/paypal/capture-order').toString(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ orderId }),
        });

        const data = (await response.json().catch((err) => {
          console.error('Failed to parse PayPal capture response:', err);
          return {};
        })) as {
          error?: unknown;
          paymentId?: string;
          user?: {
            coins?: number;
            resources?: UserResourceLimits;
            baseResources?: Record<string, number>;
          };
        };

        if (!response.ok) {
          throw new Error(extractApiErrorCode(data, 'ERR_PAYPAL_ORDER_CAPTURE'));
        }

        if (data.paymentId) {
          setPaymentId(data.paymentId);
        } else {
          const resolvedId = await lookupPaymentIdByOrder(token, orderId);
          if (resolvedId) setPaymentId(resolvedId);
        }

        if (data.user) {
          updateCachedUser({
            ...(typeof data.user.coins === 'number' ? { coins: data.user.coins } : {}),
            ...(data.user.resources ? { resources: data.user.resources } : {}),
            ...(data.user.baseResources ? { baseResources: data.user.baseResources } : {}),
          });
          if (typeof data.user.coins === 'number') {
            window.dispatchEvent(new CustomEvent('coins:update', { detail: { coins: data.user.coins } }));
          }
          if (data.user.resources) {
            window.dispatchEvent(new CustomEvent('resources:update', { detail: { resources: data.user.resources, baseResources: data.user.baseResources } }));
          }
          window.dispatchEvent(new Event('user:refresh'));
        }

        if (window.opener && !window.opener.closed) {
          window.opener.postMessage({ type: 'PAYPAL_SUCCESS' }, window.location.origin);
          window.close();
          return;
        }

        setSuccess(true);
      } catch (error: unknown) {
        const code = error instanceof Error ? error.message : 'ERR_PAYPAL_ORDER_CAPTURE';
        if (ALREADY_CAPTURED_CODES.has(code)) {
          const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
          if (token && orderId) {
            const resolvedId = await lookupPaymentIdByOrder(token, orderId);
            if (resolvedId) setPaymentId(resolvedId);
          }
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage({ type: 'PAYPAL_SUCCESS' }, window.location.origin);
            window.close();
            return;
          }
          setSuccess(true);
          return;
        }
        const message = code === 'ERR_PAYPAL_ORDER_MISSING'
          ? t('orderNotFound')
          : tBackend.has(code)
            ? tBackend(code)
            : t('paymentFailedDesc');
        setErrorMessage(message);
        showError(message);
      } finally {
        setLoading(false);
      }
    };

    void handlePaymentSuccess();
  }, [router, searchParams, showError, t, tBackend]);

  const isFreeOrder = (searchParams.get('orderId') || searchParams.get('token') || '').startsWith('FREE-');

  return { loading, success, isFreeOrder, paymentId, errorMessage };
}
