'use client';

import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { openRazorpayCheckout } from '@/utils/razorpay';
import type { UserResourceLimits } from '@/utils/userCache';

export interface RazorpayOrderResponse {
  id?: string;
  paymentId?: string;
  bypassPaypal?: boolean;
  amount?: number;
  currency?: string;
  keyId?: string;
  name?: string;
  error?: unknown;
}

export interface RazorpayVerifyResponse {
  ok?: boolean;
  alreadyProcessed?: boolean;
  paymentId?: string;
  user?: {
    coins?: number;
    resources?: UserResourceLimits;
    baseResources?: Record<string, number>;
  };
  error?: unknown;
}

interface RunRazorpayPlanCheckoutParams {
  token: string;
  planId: string;
  planName: string;
  billingCycle: string;
  couponCode: string;
  currency?: string | null;
  isFree: boolean;
  fallbackKeyId: string;
  translateError: (code: string, fallback: string) => string;
  onPaymentFailed: (msg: string) => void;
  onOrderCreated: (orderId: string) => void;
  onCheckoutOpened?: () => void;
  onCheckoutCompleted?: () => void;
  onBypass: (orderId: string, paymentId?: string) => void;
  onVerified: (orderId: string, user?: RazorpayVerifyResponse['user'], paymentId?: string) => void;
}

export async function runRazorpayPlanCheckout({
  token,
  planId,
  planName,
  billingCycle,
  couponCode,
  currency,
  isFree,
  fallbackKeyId,
  translateError,
  onPaymentFailed,
  onOrderCreated,
  onCheckoutOpened,
  onCheckoutCompleted,
  onBypass,
  onVerified,
}: RunRazorpayPlanCheckoutParams): Promise<void> {
  const res = await fetchWithRetry(createApiUrl('/api/razorpay/create-order').toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      planId,
      billingCycle,
      couponCode: couponCode.trim() || undefined,
      currency: currency || undefined,
    }),
  });

  const data = (await res.json().catch((err) => {
    console.error('Failed to parse Razorpay plan order response:', err);
    return {};
  })) as RazorpayOrderResponse;
  if (!res.ok) {
    const code = extractApiErrorCode(data, isFree ? 'ERR_ORDER_FAILED' : 'ERR_RAZORPAY_ORDER_CREATION');
    throw new Error(translateError(code, isFree ? 'orderFailed' : 'razorpayOrderFailed'));
  }

  if (data.bypassPaypal) {
    onBypass(data.id || '', data.paymentId);
    return;
  }

  if (!data.id || typeof data.amount !== 'number' || !data.currency) {
    throw new Error(translateError('ERR_RAZORPAY_ORDER_CREATION', 'razorpayOrderFailed'));
  }

  onOrderCreated(data.id);
  const checkoutResponse = await openRazorpayCheckout({
    key: data.keyId || fallbackKeyId,
    orderId: data.id,
    amount: data.amount,
    currency: data.currency,
    name: data.name || 'PteroDash',
    description: `${planName} — ${billingCycle}`,
    onOpen: onCheckoutOpened,
    onSuccessStart: onCheckoutCompleted,
    onPaymentFailed,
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

  const verifyData = (await verifyRes.json().catch((err) => {
    console.error('Failed to parse Razorpay verify response:', err);
    return {};
  })) as RazorpayVerifyResponse;
  if (!verifyRes.ok) {
    const code = extractApiErrorCode(verifyData, 'ERR_RAZORPAY_ORDER_CAPTURE');
    throw new Error(translateError(code, 'paymentFailed'));
  }

  onVerified(checkoutResponse.razorpay_order_id, verifyData.user, verifyData.paymentId);
}
