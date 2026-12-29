'use client';

import React from 'react';
import { PlanBasicFields } from './PlanBasicFields';
import { PlanPricingFields } from './PlanPricingFields';
import { PlanResourceFields } from './PlanResourceFields';
import type { PlanFormData } from '@/hooks/admin/plan/usePlanForm';

interface PlanFormProps {
  formData: PlanFormData;
  currentStep?: string;
  validationErrors: Record<string, string>;
  saving: boolean;
  onInputChange: (field: string, value: string | number | boolean | string[] | null) => void;
  onSubmit: () => Promise<void>;
  onCancel: () => void;
  initialCategories?: Array<{ id: string; name: string; planCount: number }>;
}

export function PlanForm({
  formData,
  validationErrors,
  saving: _saving,
  onInputChange,
  onSubmit,
  currentStep,
  initialCategories,
}: PlanFormProps) {
  return (
    <form
      id="create-plan-form"
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit();
      }}
      className="space-y-6"
    >
      {(!currentStep || currentStep === 'basics') && (
        <div className="animate-in fade-in duration-200">
          <PlanBasicFields
            name={formData.name}
            description={formData.description}
            category={formData.category}
            visibility={(formData.visibility as 'public' | 'unlisted') || 'public'}
            popular={formData.popular}
            availableAt={formData.availableAt}
            availableUntil={formData.availableUntil}
            stock={formData.stock}
            limitPerCustomer={formData.limitPerCustomer}
            validationErrors={validationErrors}
            initialCategories={initialCategories}
            onInputChange={onInputChange}
          />
        </div>
      )}

      {(!currentStep || currentStep === 'pricing') && (
        <div className={`animate-in fade-in duration-200 ${!currentStep ? 'border-t border-foreground/[0.06] pt-6' : ''}`}>
          <PlanPricingFields
            pricePerMonth={formData.pricePerMonth}
            strikeThroughPrice={formData.strikeThroughPrice}
            billingOptions={formData.billingOptions}
            availableBillingCycles={formData.availableBillingCycles}
            billingCycleDiscounts={formData.billingCycleDiscounts}
            onInputChange={onInputChange}
          />
        </div>
      )}

      {(!currentStep || currentStep === 'resources') && (
        <div className={`animate-in fade-in duration-200 ${!currentStep ? 'border-t border-foreground/[0.06] pt-6' : ''}`}>
          <PlanResourceFields productContent={formData.productContent} onInputChange={onInputChange} />
        </div>
      )}
    </form>
  );
}
