"use client";

import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/ui/ToastProvider';
import { Drawer } from '@/components/ui/Drawer';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { PenTool, Loader2, Save, Ban, Trash2, Power } from 'lucide-react';
import { usePlanEdit } from '@/hooks/admin/plan/usePlanEdit';
import { isValidPlanPrice } from '@/hooks/admin/plan/planApi';
import { PlanEditForm } from './PlanEditForm';
import { DrawerPlanSkeleton } from './DrawerPlanSkeleton';
import { DisablePlanDrawer } from './DisablePlanDrawer';
import { useTranslations } from 'next-intl';

export interface EditPlanWrapperProps {
  isOpen?: boolean;
  planId: string;
  onClose: () => void;
  onSaveSuccess: () => void;
  onDeletePlan: (planId: string, planName: string) => Promise<boolean | void>;
  preloadedCategories?: Array<{ id: string; name: string; planCount: number }>;
}

export function EditPlanWrapper({
  isOpen = true,
  planId,
  onClose,
  onSaveSuccess,
  onDeletePlan,
  preloadedCategories,
}: EditPlanWrapperProps) {
  const { loading, saving, error, plan, validationErrors, loadPlan, handleInputChange, handleSubmit, setPlanEnabled } = usePlanEdit();
  const { showSuccess, showError } = useToast();
  const [isDeleteDrawerOpen, setIsDeleteDrawerOpen] = useState(false);
  const [isDisableDrawerOpen, setIsDisableDrawerOpen] = useState(false);
  const t = useTranslations('Admin.plan');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');

  useEffect(() => {
    if (!isOpen || !planId) return;
    loadPlan(planId);
  }, [isOpen, planId, loadPlan]);

  const hasActiveUsers = (plan?.currentUsers ?? 0) > 0;
  const isInvalid = !plan || !plan.name || !plan.category || !plan.description || !isValidPlanPrice(plan.pricePerMonth);

  const handleConfirmDisable = async () => {
    if (!plan) return;
    await setPlanEnabled(plan.id, false);
    showSuccess(t('planDisabled', { name: plan.name }));
    onSaveSuccess();
    onClose();
  };

  const handleConfirmDelete = async () => {
    if (!plan) return;
    if (hasActiveUsers) {
      throw new Error('ERR_PLAN_ASSIGNED_TO_USERS');
    }
    const deleted = await onDeletePlan(planId, plan.name);
    if (deleted !== false) {
      onSaveSuccess();
      onClose();
    }
  };

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        title={t('editPlanTitle')}
        subtitle={t('editPlanSubtitle')}
        icon={<PenTool className="text-fg-secondary" size={22} />}
        footer={
          !loading && plan ? (
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  if (hasActiveUsers) {
                    showError(t('cannotDeleteActivePlan'));
                    return;
                  }
                  setIsDeleteDrawerOpen(true);
                }}
                disabled={saving || hasActiveUsers}
                title={hasActiveUsers ? t('cannotDeleteActivePlan') : t('deletePlan')}
                className={`inline-flex shrink-0 justify-center items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
                  hasActiveUsers || saving
                    ? 'border-line bg-surface-4 text-fg-faint cursor-not-allowed'
                    : 'border-red-500/20 bg-red-500/10 text-red-500 hover:bg-red-500/20'
                }`}
              >
                <Trash2 size={14} className="shrink-0" />
                <span>{t('deletePlan')}</span>
              </button>

              {plan.enabled ? (
                <button
                  type="button"
                  onClick={() => setIsDisableDrawerOpen(true)}
                  disabled={saving}
                  className={`inline-flex shrink-0 justify-center items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
                    saving
                      ? 'border-line bg-surface-4 text-fg-faint cursor-not-allowed'
                      : 'border-line bg-transparent text-fg-dim hover:border-line-card hover:text-fg-secondary hover:bg-foreground/5'
                  }`}
                >
                  <Ban size={14} className="shrink-0" />
                  <span>{t('disablePlan')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await setPlanEnabled(plan.id, true);
                      showSuccess(t('planEnabled', { name: plan.name }));
                      onSaveSuccess();
                      onClose();
                    } catch (e: unknown) {
                      const msg = e instanceof Error ? e.message : String(e);
                      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
                    }
                  }}
                  disabled={saving}
                  className={`inline-flex shrink-0 justify-center items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
                    saving
                      ? 'border-line bg-surface-4 text-fg-faint cursor-not-allowed'
                      : 'border-line bg-transparent text-fg-dim hover:border-line-card hover:text-fg-secondary hover:bg-foreground/5'
                  }`}
                >
                  <Power size={14} className="shrink-0" />
                  <span>{t('enablePlan')}</span>
                </button>
              )}

              <button
                type="button"
                disabled={saving || isInvalid}
                onClick={async () => {
                  try {
                    await handleSubmit();
                    showSuccess(t('planUpdated'));
                    onSaveSuccess();
                    onClose();
                  } catch (e: unknown) {
                    const msg = e instanceof Error ? e.message : String(e);
                    showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
                  }
                }}
                className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
                  saving || isInvalid
                    ? "bg-surface-4 text-fg-dim border border-line cursor-not-allowed"
                    : "bg-[#FF5722] border border-[#FF5722] text-white hover:bg-[#F4511E]"
                }`}
              >
                {saving ? <Loader2 size={14} className="animate-spin shrink-0" /> : <Save size={14} className="shrink-0" />}
                <span>{t('saveChanges')}</span>
              </button>
            </div>
          ) : null
        }
      >
        {loading ? (
          <DrawerPlanSkeleton />
        ) : error || !plan ? (
          <div className="flex flex-col items-center justify-center min-h-[300px] text-center p-6">
            <p className="text-red-600 dark:text-red-400 text-sm mb-4">{error || t('planNotFound')}</p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line bg-surface-4 px-4 py-2 text-sm font-medium text-fg-secondary hover:bg-surface-5"
            >
              {tCommon('close')}
            </button>
          </div>
        ) : (
          <div className="flex flex-col min-h-[300px] pb-8">
            <PlanEditForm
              plan={plan}
              saving={saving}
              validationErrors={validationErrors}
              onInputChange={handleInputChange}
              onSubmit={async () => {
                await handleSubmit();
                onSaveSuccess();
                onClose();
              }}
              onCancel={onClose}
              initialCategories={preloadedCategories}
            />
          </div>
        )}
      </Drawer>

      {plan && (
        <>
          <DisablePlanDrawer
            isOpen={isDisableDrawerOpen}
            onClose={() => setIsDisableDrawerOpen(false)}
            onConfirm={handleConfirmDisable}
            planName={plan.name}
            planDescription={plan.description}
          />

          <DeleteDrawer
            isOpen={isDeleteDrawerOpen}
            onClose={() => setIsDeleteDrawerOpen(false)}
            onConfirm={handleConfirmDelete}
            entityType={t('planEntityType')}
            entityName={plan.name}
            entitySubText={plan.description}
            warningPoints={[
              t('deleteWarning1'),
              t('deleteWarning2'),
              t('deleteWarning3'),
            ]}
            requireConfirmText={true}
          />
        </>
      )}
    </>
  );
}
