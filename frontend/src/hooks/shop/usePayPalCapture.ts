'use client';

import { useState, useEffect, useRef } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from '@/i18n/routing';
import { updateCachedUser, fetchCurrentUser, type UserResourceLimits } from '@/utils/userCache';

const ALREADY_CAPTURED_CODES = new Set([
  'ORDER_ALREADY_CAPTURED',
  'ERR_ORDER_ALREADY_CAPTURED',
  'ERR_PAYPAL_ORDER_ALREADY_CAPTURED',
]);

export function usePayPalCapture() {
  const t = useTranslations('Shop');
  const tBackend = useTranslations('BackendErrors');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showError } = useToast();
  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(false);

  const hasCaptured = useRef(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (hasCaptured.current) return;
    hasCaptured.current = true;

    const scheduleDashboardRedirect = () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = setTimeout(() => router.push('/dashboard'), 4000);
    };

    const handlePaymentSuccess = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        if (!token) {
          router.push('/login');
          return;
        }

        const orderId = searchParams.get('token') || searchParams.get('orderId');
        if (!orderId) {
          throw new Error('ERR_PAYPAL_ORDER_MISSING');
        }

        if (orderId.startsWith('FREE-')) {
          void fetchCurrentUser({ force: true }).catch((err) => {
            console.error('Failed to refresh user after free order:', err);
          });
          window.dispatchEvent(new Event('user:refresh'));
          setSuccess(true);
          scheduleDashboardRedirect();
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
          user?: {
            coins?: number;
            resources?: UserResourceLimits;
            baseResources?: Record<string, number>;
          };
        };

        if (!response.ok) {
          throw new Error(extractApiErrorCode(data, 'ERR_PAYPAL_ORDER_CAPTURE'));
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
        scheduleDashboardRedirect();
      } catch (error: unknown) {
        const code = error instanceof Error ? error.message : 'ERR_PAYPAL_ORDER_CAPTURE';
        if (ALREADY_CAPTURED_CODES.has(code)) {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage({ type: 'PAYPAL_SUCCESS' }, window.location.origin);
            window.close();
            return;
          }
          setSuccess(true);
          scheduleDashboardRedirect();
          return;
        }
        const message = code === 'ERR_PAYPAL_ORDER_MISSING'
          ? t('orderNotFound')
          : tBackend.has(code)
          ? tBackend(code)
          : t('paymentFailed');
        showError(message);
        router.push('/shop');
      } finally {
        setLoading(false);
      }
    };

    void handlePaymentSuccess();

    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
    };
  }, [router, searchParams, showError, t, tBackend]);

  const isFreeOrder = (searchParams.get('orderId') || searchParams.get('token') || '').startsWith('FREE-');

  return { loading, success, isFreeOrder };
}
