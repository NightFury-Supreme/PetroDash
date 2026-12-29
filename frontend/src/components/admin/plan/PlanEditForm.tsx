'use client';

import React from 'react';
import { PlanBasicFields } from './PlanBasicFields';
import { PlanPricingFields } from './PlanPricingFields';
import { PlanResourceFields } from './PlanResourceFields';
import type { PlanFormData } from '@/hooks/admin/plan/usePlanEdit';

interface PlanEditFormProps {
  plan: PlanFormData;
  saving: boolean;
  validationErrors?: Record<string, string>;
  onInputChange: (path: string, value: string | number | boolean | string[] | null) => void;
  onSubmit: (e?: React.FormEvent) => void;
  onCancel: () => void;
  onDelete?: () => void;
  initialCategories?: Array<{ id: string; name: string; planCount: number }>;
}

export function PlanEditForm({
  plan,
  saving: _saving,
  validationErrors = {},
  onInputChange,
  onSubmit,
  initialCategories,
}: PlanEditFormProps) {
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit(e);
  };

  return (
    <form id="edit-plan-form" onSubmit={handleSubmit} className="space-y-6">
      <PlanBasicFields
        name={plan.name}
        description={plan.description}
        category={plan.category}
        visibility={(plan.visibility as 'public' | 'unlisted') || 'public'}
        popular={plan.popular}
        availableAt={plan.availableAt}
        availableUntil={plan.availableUntil}
        stock={plan.stock}
        limitPerCustomer={plan.limitPerCustomer}
        validationErrors={validationErrors}
        initialCategories={initialCategories}
        onInputChange={onInputChange}
      />

      <div className="border-t border-foreground/[0.06] pt-6">
        <PlanPricingFields
          pricePerMonth={plan.pricePerMonth}
          strikeThroughPrice={plan.strikeThroughPrice}
          billingOptions={plan.billingOptions}
          availableBillingCycles={plan.availableBillingCycles}
          billingCycleDiscounts={plan.billingCycleDiscounts}
          lockBillingType
          onInputChange={onInputChange}
        />
      </div>

      <div className="border-t border-foreground/[0.06] pt-6">
        <PlanResourceFields productContent={plan.productContent} onInputChange={onInputChange} />
      </div>
    </form>
  );
}
