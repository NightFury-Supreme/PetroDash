"use client";

import React, { useState, useCallback, useMemo, useEffect } from "react";
import { useRouter } from "@/i18n/routing";
import { Server, Loader2 } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { CreateServerDrawerSkeleton } from "./CreateServerDrawerSkeleton";
import { useServerCreate, CreateFormData } from "@/hooks/server";
import { useToast } from "@/components/ui/ToastProvider";
import { useTranslations } from "next-intl";
import {
  CreateServerStepper,
  StepItem,
} from "./steps/CreateServerStepper";
import { CreateServerResourcesStep } from "./steps/CreateServerResourcesStep";
import { CreateServerSoftwareStep } from "./steps/CreateServerSoftwareStep";
import { CreateServerLocationStep } from "./steps/CreateServerLocationStep";
import { CreateServerSummaryStep } from "./steps/CreateServerSummaryStep";
import { HourlyCostBanner } from "./HourlyCostBanner";

interface CreateServerDrawerProps {
  isOpen?: boolean;
  onClose: () => void;
  onUpdate?: () => void;
}

export function CreateServerDrawer({ isOpen = true, onClose, onUpdate }: CreateServerDrawerProps) {
  const router = useRouter();
  const { showError, showSuccess } = useToast();
  const t = useTranslations("Dashboard");
  const tCommon = useTranslations("Common");
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setCurrentStepIndex(0);
    }
  }

  const STEPS: StepItem[] = useMemo(() => [
    { id: "resources", label: t("resourceLimits") },
    { id: "software", label: t("software") },
    { id: "location", label: t("location") },
    { id: "summary", label: t("summary") },
  ], [t]);

  const currentStep = STEPS[currentStepIndex].id;


  const {
    loading,
    error,
    eggs,
    locations,
    form,
    setForm,
    violations,
    saving,
    remaining,
    exceeds,
    isFormValid,
    handleSave,
    isHourly,
    billingConfig,
    coins,
  } = useServerCreate({ enabled: isOpen });

  useEffect(() => {
    if (isOpen && error) showError(error);
  }, [isOpen, error, showError]);

  const updateValue = useCallback((key: keyof CreateFormData, v: number | string) => {
    setForm((prev) => ({ ...prev, [key]: v }));
  }, [setForm]);

  const groupedEggs = useMemo(() => {
    const groups: Record<string, typeof eggs> = {};
    eggs.forEach((egg) => {
      const cat = egg.categoryName || t("uncategorized");
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(egg);
    });
    return groups;
  }, [eggs, t]);

  const isNextDisabled = useMemo(() => {
    if (currentStep === "resources") {
      const missingName = !form.name.trim();
      const anyExceeded = Object.values(exceeds).some(Boolean);
      const resourceViolations = [
        "diskMb",
        "memoryMb",
        "cpuPercent",
        "backups",
        "databases",
        "allocations",
      ].some((k) => (violations as Record<string, string>)[k]);
      return missingName || anyExceeded || resourceViolations;
    }
    if (currentStep === "software") {
      const selectedEgg = eggs.find((e) => e.id === form.eggId);
      return !form.eggId || (!isHourly && !selectedEgg?.isPlanAllowed);
    }
    if (currentStep === "location") {
      const selectedLoc = locations.find((l) => l.id === form.locationId);
      return !form.locationId || (!isHourly && !selectedLoc?.isPlanAllowed);
    }
    return false;
  }, [currentStep, form.name, form.eggId, form.locationId, exceeds, violations, eggs, locations, isHourly]);

  const handleFinalSubmit = async (e: React.MouseEvent) => {
    const created = await handleSave(e);
    if (created) {
      showSuccess(t("serverCreatedSuccess"));
      if (onUpdate) onUpdate();
      onClose();
      if (created.id) {
        router.push(`/servers/${encodeURIComponent(created.id)}`);
      }
    }
  };

  const selectedEggObj = eggs.find((e) => e.id === form.eggId);
  const selectedLocObj = locations.find((l) => l.id === form.locationId);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t("createServer")}
      subtitle={t("deployNewServer")}
      icon={<Server className="text-fg-secondary" size={22} />}
      footer={
        <div className="w-full">
          {!loading && isHourly && (
            <HourlyCostBanner
              variant="footer"
              limits={form}
              rates={billingConfig.ratesPerHour}
              coins={coins}
              locationHourlyRate={Number(selectedLocObj?.hourlyRate || 0)}
              eggHourlyRate={Number(selectedEggObj?.hourlyRate || 0)}
            />
          )}
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            {currentStepIndex > 0 && (
              <button
                onClick={() => setCurrentStepIndex((i) => i - 1)}
                className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line bg-transparent px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-fg-secondary"
              >
                {tCommon("back")}
              </button>
            )}

            {currentStepIndex < STEPS.length - 1 ? (
              <button
                onClick={() => setCurrentStepIndex((i) => i + 1)}
                disabled={isNextDisabled}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] border border-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#F4511E] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t("nextStep")}
              </button>
            ) : (
              <button
                onClick={handleFinalSubmit}
                disabled={saving || !isFormValid}
                className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
                  saving || !isFormValid
                    ? "bg-surface-4 text-fg-dim border border-line cursor-not-allowed"
                    : "bg-[#FF5722] border border-[#FF5722] text-white hover:bg-[#F4511E]"
                }`}
              >
                {saving ? (
                  <>
                    <Loader2 size={14} className="animate-spin shrink-0" /> {t("deploying")}
                  </>
                ) : (
                  t("createServer")
                )}
              </button>
            )}
          </div>
        </div>
      }
    >
      {loading ? (
        <CreateServerDrawerSkeleton />
      ) : (
        <div className="flex flex-col min-h-[300px]">
          <CreateServerStepper steps={STEPS} currentIndex={currentStepIndex} />

          <div className="flex-1 pb-8 min-w-0">
            {currentStep === "resources" && (
              <CreateServerResourcesStep
                form={form}
                remaining={remaining}
                violations={violations}
                exceeds={exceeds}
                updateValue={updateValue}
                isHourly={isHourly}
                billingRates={billingConfig.ratesPerHour}
              />
            )}

            {currentStep === "software" && (
              <CreateServerSoftwareStep
                groupedEggs={groupedEggs}
                selectedEggId={form.eggId}
                violations={violations}
                onSelectEgg={(eggId) => updateValue("eggId", eggId)}
                isHourly={isHourly}
              />
            )}

            {currentStep === "location" && (
              <CreateServerLocationStep
                locations={locations}
                selectedLocationId={form.locationId}
                violations={violations}
                onSelectLocation={(locId) => updateValue("locationId", locId)}
                isHourly={isHourly}
              />
            )}

            {currentStep === "summary" && (
              <CreateServerSummaryStep
                form={form}
                eggs={eggs}
                locations={locations}
              />
            )}
          </div>
        </div>
      )}
    </Drawer>
  );
}
