'use client';

import { useMemo } from 'react';
import { useAppConfig } from '@/hooks/useAppConfig';

export type PaymentGatewayId = 'paypal' | 'razorpay';

export interface PaymentGateways {
  gateways: PaymentGatewayId[];
  paypalEnabled: boolean;
  razorpayEnabled: boolean;
  razorpayKeyId: string;
  singleGateway: PaymentGatewayId | null;
  configLoading: boolean;
}

export function usePaymentGateways(): PaymentGateways {
  const { config, loading } = useAppConfig();
  return useMemo(() => {
    const paypalEnabled = Boolean(config.payments?.paypal?.enabled);
    const razorpayEnabled = Boolean(config.payments?.razorpay?.enabled);
    const razorpayKeyId = config.payments?.razorpay?.keyId || '';
    const gateways: PaymentGatewayId[] = [];
    if (paypalEnabled) gateways.push('paypal');
    if (razorpayEnabled) gateways.push('razorpay');
    return {
      gateways,
      paypalEnabled,
      razorpayEnabled,
      razorpayKeyId,
      singleGateway: gateways.length === 1 ? gateways[0] : null,
      configLoading: loading,
    };
  }, [config, loading]);
}
