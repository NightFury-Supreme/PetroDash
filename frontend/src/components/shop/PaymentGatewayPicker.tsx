'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { PayPalIcon, RazorpayIcon } from '@/components/admin/settings/Shared';
import type { PaymentGatewayId } from '@/hooks/usePaymentGateways';

interface PaymentGatewayPickerProps {
  gateways: PaymentGatewayId[];
  totalActiveGateways?: number;
  selectedCurrency?: string;
  selectedGateway: PaymentGatewayId;
  onSelect: (gw: PaymentGatewayId) => void;
}

export function PaymentGatewayPicker({
  gateways,
  totalActiveGateways = gateways.length,
  selectedCurrency,
  selectedGateway,
  onSelect,
}: PaymentGatewayPickerProps) {
  const t = useTranslations('Shop');
  const tCurrency = useTranslations('Shop.currency');

  if (gateways.length === 1 && totalActiveGateways > 1 && selectedCurrency) {
    const label = gateways[0] === 'razorpay' ? t('razorpay') : t('paypal');
    return (
      <p className="flex items-center gap-1.5 text-[11px] text-fg-faint">
        {gateways[0] === 'razorpay' ? <RazorpayIcon size={12} /> : <PayPalIcon size={12} />}
        <span>{tCurrency('gatewaySingleHint', { gateway: label, currency: selectedCurrency })}</span>
      </p>
    );
  }

  if (gateways.length <= 1) return null;

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
        {t('paymentGateway')}
      </p>
      <div className="flex w-full items-center gap-4">
        {gateways.map((gw, idx) => {
          const selected = selectedGateway === gw;
          return (
            <React.Fragment key={gw}>
              {idx > 0 && <span aria-hidden="true" className="h-4 w-px shrink-0 bg-foreground/15" />}
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(gw)}
                className={`relative inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap px-3 text-[13px] font-medium transition-colors duration-200 ${
                  selected ? 'text-foreground' : 'text-fg-dim hover:text-fg-body'
                }`}
              >
                {gw === 'razorpay' ? <RazorpayIcon size={14} /> : <PayPalIcon size={14} />}
                <span>{gw === 'razorpay' ? t('razorpay') : t('paypal')}</span>
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0.5 left-1/2 h-[2px] w-7 -translate-x-1/2 rounded-full bg-[#FF5722] transition-all duration-200 ease-out ${
                    selected ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                  }`}
                />
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
