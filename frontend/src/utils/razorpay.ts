export interface RazorpayCheckoutResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface RazorpaySubscriptionResponse {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
}

export interface RazorpaySubscriptionOptions {
  key: string;
  subscriptionId: string;
  name: string;
  description?: string;
  themeColor?: string;
  onOpen?: () => void;
  onSuccessStart?: () => void;
  onPaymentFailed?: (message: string) => void;
}

export interface RazorpayCheckoutOptions {
  key: string;
  orderId: string;
  amount: number;
  currency: string;
  name: string;
  description?: string;
  prefill?: {
    email?: string;
    name?: string;
    contact?: string;
  };
  themeColor?: string;
  onOpen?: () => void;
  onSuccessStart?: () => void;
  onPaymentFailed?: (message: string) => void;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (response: { error?: { description?: string; reason?: string; code?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
const CHECKOUT_SCRIPT_ID = 'razorpay-checkout-js';

let scriptPromise: Promise<void> | null = null;

export function loadRazorpayScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('ERR_RAZORPAY_UNAVAILABLE'));
  }
  if (window.Razorpay) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(CHECKOUT_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('ERR_RAZORPAY_SCRIPT')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = CHECKOUT_SCRIPT_ID;
    script.src = CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('ERR_RAZORPAY_SCRIPT'));
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

export async function openRazorpayCheckout(options: RazorpayCheckoutOptions): Promise<RazorpayCheckoutResponse> {
  await loadRazorpayScript();
  if (!window.Razorpay) {
    throw new Error('ERR_RAZORPAY_UNAVAILABLE');
  }
  if (!options.key || !options.orderId) {
    throw new Error('ERR_RAZORPAY_CONFIG');
  }

  return new Promise<RazorpayCheckoutResponse>((resolve, reject) => {
    let settled = false;
    let lastFailureMessage = '';
    const rzp = new window.Razorpay!({
      key: options.key,
      amount: options.amount,
      currency: options.currency,
      name: options.name,
      description: options.description,
      order_id: options.orderId,
      prefill: options.prefill,
      theme: { color: options.themeColor || '#FF5722' },
      handler: (response: RazorpayCheckoutResponse) => {
        if (settled) return;
        settled = true;
        options.onSuccessStart?.();
        resolve(response);
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          reject(new Error(lastFailureMessage || 'ERR_RAZORPAY_DISMISSED'));
        },
        escape: true,
        backdropclose: false,
      },
    });
    rzp.on('payment.failed', (response) => {
      const msg = String(response?.error?.description || response?.error?.reason || 'ERR_RAZORPAY_GATEWAY');
      lastFailureMessage = msg;
      options.onPaymentFailed?.(msg);
    });
    options.onOpen?.();
    rzp.open();
  });
}

export async function openRazorpaySubscriptionCheckout(
  options: RazorpaySubscriptionOptions
): Promise<RazorpaySubscriptionResponse> {
  await loadRazorpayScript();
  if (!window.Razorpay) {
    throw new Error('ERR_RAZORPAY_UNAVAILABLE');
  }
  if (!options.key || !options.subscriptionId) {
    throw new Error('ERR_RAZORPAY_CONFIG');
  }

  return new Promise<RazorpaySubscriptionResponse>((resolve, reject) => {
    let settled = false;
    let lastFailureMessage = '';
    const rzp = new window.Razorpay!({
      key: options.key,
      subscription_id: options.subscriptionId,
      name: options.name,
      description: options.description,
      theme: { color: options.themeColor || '#FF5722' },
      handler: (response: RazorpaySubscriptionResponse) => {
        if (settled) return;
        settled = true;
        options.onSuccessStart?.();
        resolve(response);
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          reject(new Error(lastFailureMessage || 'ERR_RAZORPAY_DISMISSED'));
        },
        escape: true,
        backdropclose: false,
      },
    });
    rzp.on('payment.failed', (response) => {
      const msg = String(response?.error?.description || response?.error?.reason || 'ERR_RAZORPAY_GATEWAY');
      lastFailureMessage = msg;
      options.onPaymentFailed?.(msg);
    });
    options.onOpen?.();
    rzp.open();
  });
}
