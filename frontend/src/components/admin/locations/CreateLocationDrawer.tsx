'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Loader2, Check } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';
import { useLocationApi } from '@/hooks/admin/locations';
import { LocationFormBasicSection } from './LocationFormBasicSection';
import { LocationFormPlatformSection } from './LocationFormPlatformSection';
import { LocationFormPermissionsSection } from './LocationFormPermissionsSection';
import type { LocationFormData, LocationStep, PlanOption } from './types';

interface CreateLocationDrawerProps {
  isOpen?: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const INITIAL_LOCATION_FORM: LocationFormData = {
  name: '', flag: '', latencyUrl: '', serverLimit: '0', hourlyRate: '0',
  platformLocationId: '', swapMb: '-1', blockIoWeight: '500', cpuPinning: '', allowedPlans: [],
};

export function CreateLocationDrawer({ isOpen = true, onClose, onSuccess }: CreateLocationDrawerProps) {
  const t = useTranslations('admin.locations');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const { showSuccess, showError } = useToast();
  const { fetchPlans, uploadIcon, createLocation } = useLocationApi();

  const STEPS: { id: LocationStep; label: string }[] = [
    { id: 'basic', label: t('steps.basic') },
    { id: 'platform', label: t('steps.platform') },
    { id: 'permissions', label: t('steps.permissions') },
  ];

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const currentStep = STEPS[currentStepIndex].id;

  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<LocationFormData>(INITIAL_LOCATION_FORM);
  const [loading, setLoading] = useState(false);
  const [uploadingFlag, setUploadingFlag] = useState(false);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [pendingFlagFile, setPendingFlagFile] = useState<File | null>(null);
  const [flagPreview, setFlagPreview] = useState<string | null>(null);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setCurrentStepIndex(0);
      setError(null);
      setForm(INITIAL_LOCATION_FORM);
      setPendingFlagFile(null);
      setFlagPreview(null);
    }
  }
  const flagPreviewRef = useRef<string | null>(null);
  const fetchPlansRef = useRef(fetchPlans);

  useEffect(() => {
    flagPreviewRef.current = flagPreview;
  }, [flagPreview]);

  useEffect(() => {
    fetchPlansRef.current = fetchPlans;
  }, [fetchPlans]);

  useEffect(() => {
    return () => {
      if (flagPreviewRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(flagPreviewRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;
    fetchPlansRef.current()
      .then((d) => {
        if (!isMounted) return;
        const list = Array.isArray(d) ? (d as PlanOption[]) : [];
        setPlans(list);
      })
      .catch((err) => {
        console.error('Failed to load plans for location form:', err);
      })
      .finally(() => {
        if (isMounted) setLoadingPlans(false);
      });
    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  const canGoNext = () => {
    if (currentStep === 'basic') {
      return form.name.trim().length > 0 && form.latencyUrl.trim().length > 0 && (form.flag || pendingFlagFile);
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!form.name || form.name.trim().length === 0) {
      const msg = t('error.nameRequired');
      setError(msg);
      showError(msg);
      return;
    }
    if (!pendingFlagFile && (!form.flag || form.flag === 'pending')) {
      const msg = t('error.flagRequired');
      setError(msg);
      showError(msg);
      return;
    }
    if (!form.latencyUrl || form.latencyUrl.trim().length === 0) {
      const msg = t('error.nodeIpRequired');
      setError(msg);
      showError(msg);
      return;
    }

    setError(null);
    setLoading(true);
    try {
      let finalFlag = form.flag === 'pending' ? '' : form.flag;

      if (pendingFlagFile) {
        setUploadingFlag(true);
        const uploadData = await uploadIcon(pendingFlagFile);
        setUploadingFlag(false);
        finalFlag = uploadData.filePath;
      }

      await createLocation({
        name: form.name.trim(),
        flag: finalFlag,
        latencyUrl: form.latencyUrl.trim(),
        serverLimit: Number(form.serverLimit || 0),
        hourlyRate: Math.max(0, Number(form.hourlyRate || 0)),
        platform: {
          platformLocationId: form.platformLocationId.trim(),
          swapMb: Number(form.swapMb || -1),
          blockIoWeight: Number(form.blockIoWeight || 500),
          cpuPinning: form.cpuPinning.trim(),
        },
        allowedPlans: form.allowedPlans,
      });
      showSuccess(t('success.created'));
      onSuccess();
    } catch (e: unknown) {
      const errKey = e instanceof Error ? e.message : 'ERR_LOCATION_CREATE_FAILED';
      const msg = tErrorBackend.has(errKey) ? tErrorBackend(errKey) : errKey;
      setError(msg);
      showError(msg);
      setLoading(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('drawers.createTitle')}
      subtitle={t('drawers.createSubtitle')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {error && <div className="w-full sm:w-auto text-red-500 text-xs sm:text-sm sm:me-auto">{error}</div>}
          {currentStepIndex > 0 && (
            <button
              type="button"
              onClick={() => setCurrentStepIndex((i) => i - 1)}
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line bg-transparent px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-fg-secondary"
            >
              {tCommon('back')}
            </button>
          )}

          {currentStepIndex < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setCurrentStepIndex((i) => i + 1)}
              disabled={!canGoNext()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] border border-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#F4511E] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tCommon('nextStep')}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading || uploadingFlag}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] border border-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#F4511E] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading || uploadingFlag ? (
                <>
                  <Loader2 size={14} className="animate-spin shrink-0" /> {tCommon('creating')}
                </>
              ) : (
                t('actions.createLocation')
              )}
            </button>
          )}
        </div>
      }
    >
      <div className="flex flex-col min-h-[300px]">
        <div className="flex items-center justify-between mb-8">
          {STEPS.map((step, idx) => (
            <React.Fragment key={step.id}>
              <div
                className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-medium z-10 transition-colors ${idx === currentStepIndex
                    ? 'bg-[#FF5722] text-white'
                    : idx < currentStepIndex
                      ? 'bg-[#FF5722]/10 text-[#FF5722]'
                      : 'bg-foreground/[0.02] text-foreground/30 border border-foreground/[0.07]'
                  }`}
              >
                {idx < currentStepIndex ? <Check size={16} /> : idx + 1}
              </div>
              {idx < STEPS.length - 1 && (
                <div
                  className={`flex-1 h-px mx-2 sm:mx-4 transition-colors ${idx < currentStepIndex ? 'bg-[#FF5722]/50' : 'bg-foreground/[0.1]'
                    }`}
                />
              )}
            </React.Fragment>
          ))}
        </div>

        <div className="flex-1 pb-8 min-w-0">
          {currentStep === 'basic' && (
            <LocationFormBasicSection
              form={form}
              setForm={setForm}
              flagPreview={flagPreview}
              setPendingFlagFile={setPendingFlagFile}
              setFlagPreview={setFlagPreview}
              uploadingFlag={uploadingFlag}
              pendingFlagFile={pendingFlagFile}
            />
          )}

          {currentStep === 'platform' && (
            <LocationFormPlatformSection form={form} setForm={setForm} />
          )}

          {currentStep === 'permissions' && (
            <LocationFormPermissionsSection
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
