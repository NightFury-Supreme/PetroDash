'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Loader2, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Drawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/ToastProvider';
import { useAdminEggMutation } from '@/hooks/admin/eggs/useAdminEggMutation';
import { EggFormBasicSection } from './EggFormBasicSection';
import { EggFormPanelSection } from './EggFormPanelSection';
import { EggFormPermissionsSection } from './EggFormPermissionsSection';
import type { EggCategory, WizardStepId } from './types';

interface CreateEggDrawerProps {
  isOpen?: boolean;
  onClose: () => void;
  onSuccess: () => void;
  preloadedCategories?: EggCategory[];
}

export function CreateEggDrawer({
  isOpen = true,
  onClose,
  onSuccess,
  preloadedCategories,
}: CreateEggDrawerProps) {
  const t = useTranslations('admin.eggs');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const { showSuccess, showError } = useToast();
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  const {
    form,
    setForm,
    env,
    setEnv,
    submitting,
    uploadingIcon,
    plans,
    loadingPlans,
    createEgg,
    resetForm,
  } = useAdminEggMutation(undefined, { enabled: isOpen });

  const [pendingIconFile, setPendingIconFile] = useState<File | null>(null);
  const [iconPreview, setIconPreview] = useState<string | null>(null);
  const iconPreviewRef = useRef<string | null>(null);
  useEffect(() => {
    iconPreviewRef.current = iconPreview;
  }, [iconPreview]);

  useEffect(() => {
    return () => {
      if (iconPreviewRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(iconPreviewRef.current);
      }
    };
  }, []);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setCurrentStepIndex(0);
      setSaved(false);
      setFailed(false);
      setPendingIconFile(null);
      setIconPreview(null);
    }
  }

  useEffect(() => {
    if (isOpen) resetForm();
  }, [isOpen, resetForm]);

  const steps: { id: WizardStepId; label: string }[] = [
    { id: 'basic', label: t('stepDetails') },
    { id: 'panel', label: t('stepPanel') },
    { id: 'permissions', label: t('stepPermissions') },
  ];

  const currentStep = steps[currentStepIndex].id;

  const hasIcon = Boolean(pendingIconFile) || (Boolean(form.icon) && form.icon !== 'pending');
  const isBasicValid = form.name.trim() !== '' && form.category.trim() !== '' && hasIcon && form.description.trim() !== '';
  const isPanelValid = Boolean(form.pterodactylEggId) && Boolean(form.pterodactylNestId);
  const isFormValid = isBasicValid && isPanelValid;

  const handleNext = () => {
    if (currentStepIndex < steps.length - 1) {
      setCurrentStepIndex((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex((prev) => prev - 1);
    }
  };

  const handleSubmit = async () => {
    if (!isFormValid || submitting || saved) return;
    setFailed(false);
    try {
      await createEgg(pendingIconFile);
      setSaved(true);
      showSuccess(t('success.created'));
      setTimeout(() => {
        onSuccess();
      }, 800);
    } catch (err: unknown) {
      setFailed(true);
      const msg = err instanceof Error ? err.message : 'ERR_EGG_VALIDATION_FAILED';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('failed')));
      setTimeout(() => setFailed(false), 3000);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('createEggTitle')}
      subtitle={t('createEggSubtitle')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {currentStepIndex > 0 && (
            <button
              type="button"
              onClick={handleBack}
              disabled={submitting}
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line bg-transparent px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-fg-secondary disabled:opacity-50"
            >
              {t('back')}
            </button>
          )}

          {currentStepIndex < steps.length - 1 ? (
            <button
              type="button"
              onClick={handleNext}
              disabled={
                (currentStep === 'basic' && !isBasicValid) ||
                (currentStep === 'panel' && !isPanelValid)
              }
              className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] border border-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#F4511E] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {t('nextStep')}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || saved || failed || !isFormValid}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
                saved
                  ? 'bg-emerald-500 border border-emerald-500 text-white cursor-default'
                  : failed
                  ? 'bg-red-500 border border-red-500 text-white cursor-default'
                  : submitting || !isFormValid
                  ? 'bg-surface-4 text-fg-dim border border-line cursor-not-allowed'
                  : 'bg-[#FF5722] border border-[#FF5722] text-white hover:bg-[#F4511E]'
              }`}
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin shrink-0" /> {t('creating')}
                </>
              ) : saved ? (
                t('created')
              ) : failed ? (
                t('failedToCreate')
              ) : (
                t('createEgg')
              )}
            </button>
          )}
        </div>
      }
    >
      <div className="flex flex-col min-h-[300px]">
        <div className="flex items-center justify-between mb-8">
          {steps.map((step, idx) => (
            <React.Fragment key={step.id}>
              <div
                className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-medium z-10 transition-colors ${
                  idx === currentStepIndex
                    ? 'bg-[#FF5722] text-white'
                    : idx < currentStepIndex
                    ? 'bg-[#FF5722]/10 text-[#FF5722]'
                    : 'bg-foreground/[0.02] text-foreground/30 border border-foreground/[0.07]'
                }`}
              >
                {idx < currentStepIndex ? <Check size={16} /> : idx + 1}
              </div>
              {idx < steps.length - 1 && (
                <div
                  className={`flex-1 h-px mx-2 sm:mx-4 transition-colors ${
                    idx < currentStepIndex ? 'bg-[#FF5722]/50' : 'bg-foreground/[0.1]'
                  }`}
                />
              )}
            </React.Fragment>
          ))}
        </div>

        <div className="flex-1">
          {currentStep === 'basic' && (
            <EggFormBasicSection
              form={form}
              setForm={setForm}
              pendingIconFile={pendingIconFile}
              setPendingIconFile={setPendingIconFile}
              iconPreview={iconPreview}
              setIconPreview={setIconPreview}
              uploadingIcon={uploadingIcon}
              preloadedCategories={preloadedCategories}
            />
          )}

          {currentStep === 'panel' && (
            <EggFormPanelSection
              form={form}
              setForm={setForm}
              env={env}
              setEnv={setEnv}
            />
          )}

          {currentStep === 'permissions' && (
            <EggFormPermissionsSection
              form={form}
              setForm={setForm}
              plans={plans}
              loadingPlans={loadingPlans}
            />
          )}
        </div>
      </div>
    </Drawer>
  );
}
