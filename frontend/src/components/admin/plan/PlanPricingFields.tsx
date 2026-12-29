'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { useCurrency } from '@/hooks/useCurrency';
import { PlanBillingFields } from './PlanBillingFields';
import { FieldLabel, PLAN_INPUT_CLASS } from './PlanFormFields';

interface PlanPricingFieldsProps {
  pricePerMonth: number | string;
  strikeThroughPrice: number | string;
  billingOptions: {
    renewable: boolean;
    nonRenewable: boolean;
    lifetime: boolean;
  };
  availableBillingCycles: string[];
  billingCycleDiscounts?: {
    quarterly?: number;
    semiAnnual?: number;
    annual?: number;
  };
  lockBillingType?: boolean;
  onInputChange: (field: string, value: string | number | boolean | string[] | null) => void;
}

export function PlanPricingFields({
  pricePerMonth,
  strikeThroughPrice,
  billingOptions,
  availableBillingCycles,
  billingCycleDiscounts,
  lockBillingType = false,
  onInputChange,
}: PlanPricingFieldsProps) {
  const { currency } = useCurrency();
  const t = useTranslations('Admin.plan');
  const parseFloatOrEmpty = (raw: string) => (raw === '' ? '' : parseFloat(raw));

  return (
    <section className="space-y-5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
        {t('pricingAndBilling')}
      </p>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <FieldLabel>
            {billingOptions.lifetime ? t('price') : t('monthlyPrice')} ({currency}){' '}
            <span className="text-red-500">*</span>
          </FieldLabel>
          <input
            type="number"
            value={pricePerMonth}
            onChange={(e) => onInputChange('pricePerMonth', parseFloatOrEmpty(e.target.value))}
            className={`${PLAN_INPUT_CLASS} tabular-nums`}
            min="0"
            step="0.01"
          />
        </div>

        <div>
          <FieldLabel>
            {t('strikeThroughPrice')} ({currency})
          </FieldLabel>
          <input
            type="number"
            value={strikeThroughPrice}
            onChange={(e) => onInputChange('strikeThroughPrice', parseFloatOrEmpty(e.target.value))}
            className={`${PLAN_INPUT_CLASS} tabular-nums`}
            min="0"
            step="0.01"
          />
        </div>
      </div>

      <PlanBillingFields
        billingOptions={billingOptions}
        availableBillingCycles={availableBillingCycles}
        billingCycleDiscounts={billingCycleDiscounts}
        pricePerMonth={pricePerMonth}
        currency={currency}
        onChange={onInputChange}
        lockBillingType={lockBillingType}
      />
    </section>
  );
}
