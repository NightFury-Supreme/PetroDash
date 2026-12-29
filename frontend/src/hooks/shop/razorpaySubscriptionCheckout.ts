'use client';

import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { openRazorpaySubscriptionCheckout } from '@/utils/razorpay';

export interface CreateSubscriptionResponse {
  id?: string;
  subscriptionId?: string;
  provider?: 'paypal' | 'razorpay';
  status?: string;
  approvalUrl?: string | null;
  keyId?: string | null;
  currency?: string;
  amount?: number;
  name?: string;
  error?: unknown;
}

interface ConfirmSubscriptionResponse {
  ok?: boolean;
  subscriptionId?: string;
  paymentId?: string | null;
  error?: unknown;
}

interface RunRazorpaySubscriptionParams {
  token: string;
  planId: string;
  planName: string;
  billingCycle: string;
  couponCode: string;
  currency?: string | null;
  fallbackKeyId: string;
  translateError: (code: string, fallback: string) => string;
  onPaymentFailed: (msg: string) => void;
  onCheckoutOpened?: () => void;
  onCheckoutCompleted?: () => void;
  onConfirmed: (providerSubId: string, paymentId?: string | null) => void;
}

export async function runRazorpaySubscriptionCheckout({
  token,
  planId,
  planName,
  billingCycle,
  couponCode,
  currency,
  fallbackKeyId,
  translateError,
  onPaymentFailed,
  onCheckoutOpened,
  onCheckoutCompleted,
  onConfirmed,
}: RunRazorpaySubscriptionParams): Promise<void> {
  const res = await fetchWithRetry(createApiUrl('/api/subscriptions').toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      planId,
      billingCycle,
      provider: 'razorpay',
      couponCode: couponCode.trim() || undefined,
      currency: currency || undefined,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as CreateSubscriptionResponse;
  if (!res.ok) {
    const code = extractApiErrorCode(data, 'ERR_RAZORPAY_ORDER_CREATION');
    throw new Error(translateError(code, 'razorpayOrderFailed'));
  }
  if (!data.subscriptionId) {
    throw new Error(translateError('ERR_RAZORPAY_ORDER_CREATION', 'razorpayOrderFailed'));
  }

  const checkoutRes = await openRazorpaySubscriptionCheckout({
    key: data.keyId || fallbackKeyId,
    subscriptionId: data.subscriptionId,
    name: data.name || 'PteroDash',
    description: `${planName} — ${billingCycle}`,
    onOpen: onCheckoutOpened,
    onSuccessStart: onCheckoutCompleted,
    onPaymentFailed,
  });

  const confirmRes = await fetchWithRetry(createApiUrl('/api/subscriptions/confirm').toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      provider: 'razorpay',
      subscriptionId: checkoutRes.razorpay_subscription_id,
      razorpay_payment_id: checkoutRes.razorpay_payment_id,
      razorpay_signature: checkoutRes.razorpay_signature,
    }),
  });

  const confirmData = (await confirmRes.json().catch(() => ({}))) as ConfirmSubscriptionResponse;
  if (!confirmRes.ok) {
    const code = extractApiErrorCode(confirmData, 'ERR_SUBSCRIPTION_CONFIRM_FAILED');
    throw new Error(translateError(code, 'paymentFailed'));
  }

  onConfirmed(checkoutRes.razorpay_subscription_id, confirmData.paymentId);
}
