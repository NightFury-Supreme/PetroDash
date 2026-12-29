'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, CreditCard, Loader2, Plus } from 'lucide-react';
import { useToast } from '@/components/ui/ToastProvider';
import { Drawer } from '@/components/ui/Drawer';
import { usePlanForm } from '@/hooks/admin/plan/usePlanForm';
import { isValidPlanPrice } from '@/hooks/admin/plan/planApi';
import { PlanForm } from './PlanForm';

export interface NewPlanWrapperProps {
  onClose: () => void;
  onSaveSuccess: () => void;
  preloadedCategories?: Array<{ id: string; name: string; planCount: number }>;
}

export function NewPlanWrapper({
  onClose,
  onSaveSuccess,
  preloadedCategories,
}: NewPlanWrapperProps) {
  const { saving, validationErrors, handleInputChange, handleSubmit, formData } = usePlanForm();
  const { showSuccess, showError } = useToast();
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const t = useTranslations('Admin.plan');
  const tCommon = useTranslations('Common');

  const steps = [
    { id: 'basics', label: t('stepBasics') },
    { id: 'pricing', label: t('stepPricing') },
    { id: 'resources', label: t('stepResources') },
  ];

  const currentStep = steps[currentStepIndex].id;
  const isInvalid = !formData.name || !formData.category || !formData.description || !isValidPlanPrice(formData.pricePerMonth);
  const nextDisabled =
    (currentStep === 'basics' && (!formData.name || !formData.category || !formData.description)) ||
    (currentStep === 'pricing' && !isValidPlanPrice(formData.pricePerMonth));

  return (
    <Drawer
      isOpen={true}
      onClose={onClose}
      title={t('createNewPlan')}
      subtitle={t('createPlanSubtitle')}
      icon={<CreditCard className="text-fg-secondary" size={20} />}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          {currentStepIndex > 0 && (
            <button
              type="button"
              onClick={() => setCurrentStepIndex((i) => i - 1)}
              className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground"
            >
              {tCommon('back')}
            </button>
          )}

          {currentStepIndex < steps.length - 1 ? (
            <button
              type="button"
              onClick={() => setCurrentStepIndex((i) => i + 1)}
              disabled={nextDisabled}
              className="flex min-w-[140px] items-center justify-center gap-2 rounded-lg bg-[#FF5722] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#E64D1F] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {tCommon('nextStep')}
            </button>
          ) : (
            <button
              type="button"
              disabled={saving || isInvalid}
              onClick={async () => {
                try {
                  await handleSubmit();
                  showSuccess(t('planCreated'));
                  onSaveSuccess();
                  onClose();
                } catch (e: unknown) {
                  const msg = e instanceof Error ? e.message : String(e);
                  showError(msg);
                }
              }}
              className="flex min-w-[140px] items-center justify-center gap-2 rounded-lg bg-[#FF5722] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#E64D1F] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>{t('createPlan')}</span>
            </button>
          )}
        </div>
      }
    >
      <div className="flex min-h-[300px] flex-col pb-6">
        <div className="mb-7 flex items-center justify-between border-b border-foreground/[0.06] pb-5">
          {steps.map((step, idx) => {
            const isActive = idx === currentStepIndex;
            const isDone = idx < currentStepIndex;
            return (
              <React.Fragment key={step.id}>
                <button
                  type="button"
                  disabled={idx > currentStepIndex}
                  onClick={() => idx < currentStepIndex && setCurrentStepIndex(idx)}
                  className={`flex items-center gap-2 text-xs font-medium transition-colors ${
                    isActive
                      ? 'text-foreground'
                      : isDone
                        ? 'cursor-pointer text-fg-secondary hover:text-foreground'
                        : 'cursor-default text-fg-faint'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#FF5722] text-white'
                        : isDone
                          ? 'bg-[#FF5722]/15 text-[#FF5722]'
                          : 'border border-line-subtle bg-surface-4 text-fg-faint'
                    }`}
                  >
                    {isDone ? <Check size={12} strokeWidth={2.5} /> : idx + 1}
                  </span>
                  <span className="hidden sm:inline">{step.label}</span>
                </button>
                {idx < steps.length - 1 && (
                  <div
                    className={`mx-3 h-px flex-1 transition-colors ${
                      isDone ? 'bg-[#FF5722]/40' : 'bg-foreground/[0.08]'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        <PlanForm
          formData={formData as never}
          saving={saving}
          validationErrors={validationErrors}
          onInputChange={handleInputChange}
          onSubmit={async () => {
            await handleSubmit();
            onSaveSuccess();
            onClose();
          }}
          onCancel={onClose}
          currentStep={currentStep}
          initialCategories={preloadedCategories}
        />
      </div>
    </Drawer>
  );
}
